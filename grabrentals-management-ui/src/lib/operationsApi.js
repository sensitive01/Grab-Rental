import { axiosClient } from "./axiosClient";
import { simulateLatency, createApiResponse } from "./api";
import {
  initialBookings,
  initialVehicles,
  initialDrivers,
  customerRequests,
  vendorCoordinations,
} from "./mockData";

// In-memory working copies for live updates within session
let bookings = [...initialBookings];
let vehicles = [...initialVehicles];
let drivers = [...initialDrivers];
let requests = [...customerRequests];
let coordinations = [...vendorCoordinations];

export const operationsApi = {
  async getKPIs() {
    try {
      const [resBookings, resVehicles, resDrivers] = await Promise.all([
        axiosClient.get("/api/operations/bookings"),
        axiosClient.get("/api/operations/vehicles").catch(() => ({ data: { success: false } })),
        axiosClient.get("/api/operations/drivers").catch(() => ({ data: { success: false } })),
      ]);
      if (resBookings.data && resBookings.data.success && Array.isArray(resBookings.data.data)) {
        const liveList = resBookings.data.data;
        const activeTrips = liveList.filter((b) =>
          ["CONFIRMED", "ASSIGNED_TO_VENDOR", "ASSIGNED", "ON_THE_WAY", "EN_ROUTE", "IN_TRANSIT"].includes(b.status)
        ).length;
        const pendingAllocations = liveList.filter((b) => ["PENDING_ALLOCATION", "REASSIGN_REQUIRED"].includes(b.status)).length;
        const completedToday = liveList.filter((b) => b.status === "COMPLETED").length;

        const liveVehicles = (resVehicles.data && resVehicles.data.success && Array.isArray(resVehicles.data.data))
          ? resVehicles.data.data
          : [];
        const liveDrivers = (resDrivers.data && resDrivers.data.success && Array.isArray(resDrivers.data.data))
          ? resDrivers.data.data
          : [];

        return createApiResponse({
          activeTrips,
          pendingAllocations,
          availableVehicles: liveVehicles.filter((v) => v.status === "AVAILABLE").length,
          totalVehicles: liveVehicles.length,
          availableDrivers: liveDrivers.filter((d) => d.status === "AVAILABLE").length,
          totalDrivers: liveDrivers.length,
          completedToday,
          onTimeDispatchRate: 100,
        });
      }
    } catch {
      // Fallback
    }
    return createApiResponse({
      activeTrips: 0,
      pendingAllocations: 0,
      availableVehicles: 0,
      totalVehicles: 0,
      availableDrivers: 0,
      totalDrivers: 0,
      completedToday: 0,
      onTimeDispatchRate: 100,
    });
  },

  async createBooking(bookingData) {
    const res = await axiosClient.post("/api/operations/bookings", bookingData, { timeout: 30000 });
    return res.data;
  },

  async getBookings(statusFilter = "ALL") {
    try {
      const params = (statusFilter && statusFilter !== "ALL") ? { status: statusFilter } : {};
      const res = await axiosClient.get("/api/operations/bookings", { params });
      if (res.data && res.data.success && Array.isArray(res.data.data)) {
        // Map backend BookingResponse to UI shape
        const mapped = res.data.data.map((b) => {
          let dateStr = "Scheduled";
          if (b.pickupDateTime) {
            try {
              const dt = new Date(b.pickupDateTime);
              if (!isNaN(dt.getTime())) {
                dateStr = dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
              }
            } catch {}
          }
          const fareAmount = b.totalFare != null ? Number(b.totalFare) : (b.fare != null ? Number(b.fare) : 0);

          return {
            ...b,
            id: b.bookingReference || b.id,
            rawId: b.id,
            customerName: b.customerName || b.passengerName || "Customer",
            customerPhone: b.customerPhone || b.passengerPhone || "",
            pickupLocation: b.pickupAddress || b.pickupCity,
            dropLocation: b.dropAddress || b.dropCity,
            pickupCity: b.pickupCity || "",
            dropCity: b.dropCity || "",
            vehicleModel: b.vehicleModel || "",
            tripType: b.tripType || "ONE_WAY",
            serviceType: (b.tripType || "ONE_WAY").replace(/_/g, " "),
            startDate: dateStr,
            durationDays: 1,
            vehicleCategory: b.vehicleCategory,
            pickupTime: b.pickupDateTime,
            status: b.status,
            fare: fareAmount,
            totalFare: fareAmount,
            vendorPayout: b.vendorPayout != null ? Number(b.vendorPayout) : Math.round(fareAmount * 0.70),
            advancePaid: b.advancePaid != null ? Number(b.advancePaid) : 0,
            dueAmount: b.dueAmount != null ? Number(b.dueAmount) : 0,
            assignedVehicleNumber: b.vehicleNumber,
            assignedVehicleRegistration: b.vehicleNumber,
            assignedDriverName: b.driverName,
            assignedDriverPhone: b.driverPhone,
            vendorName: b.vendorBusinessName || b.vendorName || (b.vendor && (b.vendor.businessName || b.vendor.name)) || "",
            vendorPhone: b.vendorPhone || (b.vendor && b.vendor.phone) || "",
          };
        });
        return createApiResponse(mapped);
      }
    } catch {
      // Backend error or unauthenticated, return empty list
    }
    return createApiResponse([]);
  },

  async getBookingById(id) {
    try {
      const res = await axiosClient.get(`/api/operations/bookings/${id}`);
      if (res.data && res.data.success && res.data.data) {
        const b = res.data.data;
        let dateStr = "Scheduled";
        if (b.pickupDateTime) {
          try {
            const dt = new Date(b.pickupDateTime);
            if (!isNaN(dt.getTime())) {
              dateStr = dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
            }
          } catch {}
        }
        const fareAmount = b.totalFare != null ? Number(b.totalFare) : (b.fare != null ? Number(b.fare) : 0);

        let localStartProof = null;
        if (typeof window !== "undefined") {
          try {
            const raw = localStorage.getItem("grab_trip_start_readings");
            if (raw) {
              const parsed = JSON.parse(raw);
              const key = b.bookingReference || b.id;
              localStartProof = parsed[key]?.odometerProof || (b.id ? parsed[b.id]?.odometerProof : null) || (b.bookingReference ? parsed[b.bookingReference]?.odometerProof : null);
            }
          } catch {}
        }

        return createApiResponse({
          ...b,
          startOdometerProofUrl: b.startOdometerProofUrl || localStartProof || null,
          startOdometerProof: b.startOdometerProofUrl || localStartProof || null,
          id: b.bookingReference || b.id,
          rawId: b.id,
          customerName: b.customerName || b.passengerName,
          customerPhone: b.customerPhone || b.passengerPhone,
          pickupLocation: b.pickupAddress || b.pickupCity,
          dropLocation: b.dropAddress || b.dropCity,
          tripType: b.tripType || "ONE_WAY",
          serviceType: (b.tripType || "ONE_WAY").replace(/_/g, " "),
          startDate: dateStr,
          durationDays: b.rentalDays || b.durationDays || 1,
          rentalDays: b.rentalDays || b.durationDays || 1,
          pickupTime: b.pickupDateTime,
          fare: fareAmount,
          totalFare: fareAmount,
          vendorPayout: b.vendorPayout != null ? Number(b.vendorPayout) : Math.round(fareAmount * 0.70),
          advancePaid: b.advancePaid != null ? Number(b.advancePaid) : 0,
          dueAmount: b.dueAmount != null ? Number(b.dueAmount) : 0,
          assignedVehicleNumber: b.vehicleNumber,
          assignedVehicleRegistration: b.vehicleNumber,
          assignedDriverName: b.driverName,
          assignedDriverPhone: b.driverPhone,
          vendorName: b.vendorBusinessName || b.vendorName || (b.vendor && (b.vendor.businessName || b.vendor.name)) || "",
          vendorPhone: b.vendorPhone || (b.vendor && b.vendor.phone) || "",
        });
      }
    } catch {
      // Fallback
    }
    await simulateLatency();
    const booking = bookings.find((b) => b.id === id);
    if (!booking) throw new Error("Booking not found");
    return createApiResponse(booking);
  },

  async searchAvailableVehicles(params = {}) {
    try {
      const res = await axiosClient.get("/api/vehicles/search", {
        params: {
          from: params.from,
          fromCity: params.fromCity,
          to: params.to,
          toCity: params.toCity,
          stops: params.stops,
          tripType: params.tripType,
          pickupDate: params.pickupDate,
          pickupTime: params.pickupTime,
          returnDate: params.returnDate,
          tripDays: params.tripDays,
          serviceType: params.serviceType,
          distanceKm: params.distanceKm,
        },
      });
      if (res.data && res.data.success && res.data.data) {
        return createApiResponse(res.data.data);
      }
    } catch {
      // Fallback to offline or client calculations
    }
    return createApiResponse(null);
  },

  async getVehicles(status = "ALL") {
    try {
      const endpoint = status === "AVAILABLE" ? "/api/operations/vehicles/available" : "/api/operations/vehicles";
      const res = await axiosClient.get(endpoint);
      if (res.data && res.data.success && Array.isArray(res.data.data)) {
        const mapped = res.data.data.map((v) => ({
          ...v,
          registrationNumber: v.vehicleNumber,
          category: v.vehicleType,
          status: v.status || "AVAILABLE",
        }));
        if (status !== "ALL" && status !== "AVAILABLE") {
          return createApiResponse(mapped.filter((v) => v.status === status));
        }
        return createApiResponse(mapped);
      }
    } catch {
      // Backend error or unauthenticated, return empty list
    }
    return createApiResponse([]);
  },

  async getDrivers(status = "ALL") {
    try {
      const endpoint = status === "AVAILABLE" ? "/api/operations/drivers/available" : "/api/operations/drivers";
      const res = await axiosClient.get(endpoint);
      if (res.data && res.data.success && Array.isArray(res.data.data)) {
        const mapped = res.data.data.map((d) => ({
          ...d,
          id: d.id,
          name: d.name,
          phone: d.phone || "",
          badgeNumber: d.badgeNumber || d.licenseNumber || "N/A",
          licenseNumber: d.licenseNumber || "N/A",
          vendorName: d.vendorName || "Independent",
          status: d.status || "AVAILABLE",
          rating: d.rating ? Number(d.rating) : 5.0,
          tripsCompleted: d.totalTrips ?? d.tripsCompleted ?? 0,
          experienceYears: d.experienceYears ?? 0,
          badgeValidTill: d.licenseExpiry || "N/A",
          currentLocation: d.currentLocation || d.address || "Base Depot",
          languages: d.languages || ["Tamil", "English"],
        }));
        if (status !== "ALL" && status !== "AVAILABLE") {
          return createApiResponse(mapped.filter((d) => d.status === status));
        }
        return createApiResponse(mapped);
      }
      return { ...createApiError(res.data?.message || "Failed to fetch drivers", res.status || 500), data: [] };
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Unable to load chauffeurs from server.";
      console.warn("operationsApi.getDrivers error:", msg);
      return { ...createApiError(msg, err?.response?.status || 500), data: [] };
    }
  },

  async assignVehicle(bookingId, vehicleId) {
    try {
      const targetId = bookingId;
      const res = await axiosClient.post(`/api/operations/bookings/${targetId}/assign`, {
        vehicleId,
        driverId: null,
      });
      if (res.data && res.data.success) {
        return createApiResponse(res.data.data, "Vehicle assigned and forwarded to fleet owner");
      }
    } catch {
      // Fallback
    }
    await simulateLatency();
    const bIndex = bookings.findIndex((b) => b.id === bookingId);
    if (bIndex !== -1) {
      const vehicle = vehicles.find((v) => v.id === vehicleId);
      if (vehicle) {
        vehicle.status = "ON_DUTY";
        bookings[bIndex].assignedVehicleId = vehicle.id;
        bookings[bIndex].assignedVehicleNumber = vehicle.registrationNumber;
        bookings[bIndex].assignedVehicleModel = vehicle.model;
        bookings[bIndex].vendorName = vehicle.vendorName;
      }
      bookings[bIndex].status = "ASSIGNED_TO_VENDOR";
      return createApiResponse(bookings[bIndex], "Vehicle dispatched to fleet owner");
    }
    return createApiResponse(null, "Booking not found");
  },

  async assignAcceptedVendor(bookingId, { vendorId, vehicleId, driverId = null }) {
    const res = await axiosClient.post(`/api/operations/bookings/${bookingId}/assign-accepted-vendor`, {
      vendorId,
      vehicleId,
      driverId,
    });
    return res.data;
  },

  async updateVendorPayout(bookingId, vendorPayout) {
    const res = await axiosClient.patch(`/api/operations/bookings/${bookingId}/vendor-payout`, {
      vendorPayout: Number(vendorPayout),
    });
    return res.data;
  },

  async assignVehicleAndDriver(bookingId, vehicleId, driverId) {
    try {
      const targetId = bookingId;
      const res = await axiosClient.post(`/api/operations/bookings/${targetId}/assign`, {
        vehicleId,
        driverId,
      });
      if (res.data && res.data.success) {
        return createApiResponse(res.data.data, "Vehicle and driver assigned and forwarded to vendor");
      }
    } catch {
      // Fallback
    }
    await simulateLatency();
    const bIndex = bookings.findIndex((b) => b.id === bookingId);
    if (bIndex !== -1) {
      const vehicle = vehicles.find((v) => v.id === vehicleId);
      const driver = drivers.find((d) => d.id === driverId);

      if (vehicle) {
        vehicle.status = "ON_DUTY";
        bookings[bIndex].assignedVehicleId = vehicle.id;
        bookings[bIndex].assignedVehicleNumber = vehicle.registrationNumber;
      }

      if (driver) {
        driver.status = "ON_DUTY";
        bookings[bIndex].assignedDriverId = driver.id;
        bookings[bIndex].assignedDriverName = driver.name;
      }

      bookings[bIndex].status = "ASSIGNED_TO_VENDOR";
      return createApiResponse(bookings[bIndex], "Vehicle and driver assigned successfully");
    }
    throw new Error("Booking not found");
  },

  async updateTripStatus(bookingId, newStatus, milestoneText = "") {
    try {
      let backendStatus = newStatus;
      if (newStatus === "EN_ROUTE") backendStatus = "IN_TRANSIT";
      const res = await axiosClient.patch(`/api/operations/bookings/${bookingId}/status`, {
        status: backendStatus,
        milestoneText,
      });
      if (res.data && res.data.success) {
        return createApiResponse(res.data.data, `Trip status updated to ${newStatus}`);
      }
    } catch (err) {
      console.warn("Backend status update error, using fallback update:", err);
    }

    await simulateLatency();
    const bIndex = bookings.findIndex((b) => b.id === bookingId);
    if (bIndex !== -1) {
      bookings[bIndex].status = newStatus;
      if (milestoneText) {
        bookings[bIndex].tripMilestone = milestoneText;
      }

      // Release vehicle and driver if completed or cancelled
      if (["COMPLETED", "CANCELLED"].includes(newStatus)) {
        const vId = bookings[bIndex].assignedVehicleId;
        const dId = bookings[bIndex].assignedDriverId;
        if (vId) {
          const v = vehicles.find((item) => item.id === vId);
          if (v) v.status = "AVAILABLE";
        }
        if (dId) {
          const d = drivers.find((item) => item.id === dId);
          if (d) d.status = "AVAILABLE";
        }
      }

      return createApiResponse(bookings[bIndex], `Trip status updated to ${newStatus}`);
    }
    return createApiResponse({ id: bookingId, status: newStatus }, `Trip status updated to ${newStatus}`);
  },

  async completeTrip(bookingId, closingPayload) {
    try {
      const res = await axiosClient.post(`/api/operations/bookings/${bookingId}/complete-trip`, closingPayload);
      if (res.data && res.data.success) {
        return createApiResponse(res.data.data, "Trip completed successfully");
      }
      return res.data;
    } catch (err) {
      console.error("Failed to complete trip via operations API:", err);
      throw err;
    }
  },

  async sendStartOtp(bookingId, startKm) {
    try {
      const res = await axiosClient.post(`/api/operations/bookings/${bookingId}/send-start-otp`, { startKm: Number(startKm) || 0 });
      return res.data?.data || res.data;
    } catch (err) {
      console.error("Failed to send start OTP via operations API:", err);
      throw err;
    }
  },

  async verifyStartOtp(bookingId, otp, startKm, startOdometerProofUrl) {
    try {
      const payload = { otp: String(otp).trim() };
      if (startKm != null && !isNaN(Number(startKm))) {
        payload.startKm = Number(startKm);
      }
      if (startOdometerProofUrl) {
        payload.startOdometerProofUrl = startOdometerProofUrl;
      }
      const res = await axiosClient.post(`/api/operations/bookings/${bookingId}/verify-start-otp`, payload);
      return res.data?.data || res.data;
    } catch (err) {
      if (err?.response?.status && err.response.status >= 400 && err.response.status < 500) {
        console.warn("Validation notice on verifyStartOtp:", err.response?.data?.message || err.message);
      } else {
        console.error("Failed to verify start OTP via operations API:", err);
      }
      throw err;
    }
  },

  async sendBillingOtp(bookingId, endKm) {
    try {
      const res = await axiosClient.post(`/api/operations/bookings/${bookingId}/send-billing-otp`, { endKm: Number(endKm) || 0 });
      return res.data?.data || res.data;
    } catch (err) {
      console.warn("sendBillingOtp notice:", err?.response?.data?.message || err?.message || err);
      throw err;
    }
  },

  async verifyBillingOtp(bookingId, otp) {
    try {
      const res = await axiosClient.post(`/api/operations/bookings/${bookingId}/verify-billing-otp`, { otp: String(otp).trim() });
      return res.data?.data || res.data;
    } catch (err) {
      console.warn("verifyBillingOtp notice:", err?.response?.data?.message || err?.message || err);
      throw err;
    }
  },

  async getCustomerRequests() {
    await simulateLatency();
    return createApiResponse(requests);
  },

  async updateCustomerRequest(id, newStatus) {
    await simulateLatency();
    const req = requests.find((r) => r.id === id);
    if (req) req.status = newStatus;
    return createApiResponse(req, "Request status updated");
  },

  async getVendorCoordinations() {
    await simulateLatency();
    return createApiResponse(coordinations);
  },

  async addVendorCoordination(newCoord) {
    await simulateLatency();
    const record = {
      id: `VCOORD-${Math.floor(1000 + Math.random() * 9000)}`,
      ...newCoord,
      status: "OPEN",
      updatedAt: new Date().toISOString(),
    };
    coordinations.unshift(record);
    return createApiResponse(record, "Coordination log created");
  },

  async getNotifications() {
    try {
      const res = await axiosClient.get("/api/operations/notifications");
      if (res.data && res.data.success && Array.isArray(res.data.data)) {
        return createApiResponse(res.data.data);
      }
    } catch {
      // Fallback
    }
    return createApiResponse([]);
  },

  async markNotificationRead(id) {
    try {
      const res = await axiosClient.patch(`/api/operations/notifications/${id}/read`);
      return createApiResponse(res.data?.data || "OK");
    } catch {
      return createApiResponse("OK");
    }
  },

  async markAllNotificationsRead() {
    try {
      const res = await axiosClient.post("/api/operations/notifications/mark-all-read");
      return createApiResponse(res.data?.data || "OK");
    } catch {
      return createApiResponse("OK");
    }
  },

  async getUnreadNotificationCount() {
    try {
      const res = await axiosClient.get("/api/operations/notifications/unread-count");
      if (res.data && res.data.success && res.data.data) {
        return createApiResponse(res.data.data.unreadCount || 0);
      }
    } catch {
      // Fallback
    }
    return createApiResponse(0);
  },

  async verifyBookingPayment(bookingIdOrRef, { action, rejectionReason }) {
    const res = await axiosClient.post(`/api/operations/bookings/${bookingIdOrRef}/verify-payment`, {
      action,
      rejectionReason,
    });
    return res.data;
  },

  async sendScenarioInvoice(bookingIdOrRef, scenario = 1, customPhone) {
    try {
      const params = { scenario };
      if (customPhone) params.customPhone = customPhone;
      const res = await axiosClient.post(`/api/operations/bookings/${bookingIdOrRef}/send-scenario-invoice`, null, { params });
      return createApiResponse(res.data?.data || "Invoice dispatched successfully via WhatsApp");
    } catch (err) {
      console.error(`sendScenarioInvoice (scenario ${scenario}) error:`, err);
      return createApiError(err?.response?.data?.message || err?.message || "Failed to dispatch WhatsApp invoice");
    }
  },

  async sendWhatsAppInvoice(bookingIdOrRef, customPhone) {
    try {
      const params = customPhone ? { customPhone } : {};
      const res = await axiosClient.post(`/api/operations/bookings/${bookingIdOrRef}/send-whatsapp-invoice`, null, { params });
      return createApiResponse(res.data?.data || "Official tax invoice dispatched successfully via WhatsApp");
    } catch (err) {
      console.error("sendWhatsAppInvoice error:", err);
      return createApiError(err?.response?.data?.message || err?.message || "Failed to dispatch WhatsApp invoice");
    }
  },

  async sendWhatsAppBookingBill(bookingIdOrRef, customPhone) {
    try {
      const params = customPhone ? { customPhone } : {};
      const res = await axiosClient.post(`/api/operations/bookings/${bookingIdOrRef}/send-booking-bill`, null, { params });
      return createApiResponse(res.data?.data || "Booking confirmation bill dispatched successfully via WhatsApp");
    } catch (err) {
      console.error("sendWhatsAppBookingBill error:", err);
      return createApiError(err?.response?.data?.message || err?.message || "Failed to dispatch WhatsApp booking bill");
    }
  },
};
