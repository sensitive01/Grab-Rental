import { axiosClient } from "./axiosClient";

export function normalizeBooking(b) {
  if (!b) return null;
  const total = Number(b.totalFare || 0);
  const advance = Number(b.advancePaid || 0);
  const vendorNet = b.vendorPayout != null ? Number(b.vendorPayout) : (b.vendorNet != null ? Number(b.vendorNet) : Math.round(total * 0.90));
  const due = Number(b.dueAmount != null ? b.dueAmount : vendorNet);
  const platformFee = Math.max(0, Math.round(total - vendorNet));

  let pickupDateStr = "";
  if (b.pickupDateTime) {
    try {
      const dt = new Date(b.pickupDateTime);
      pickupDateStr = dt.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      pickupDateStr = String(b.pickupDateTime);
    }
  }

  const bookingKey = b.bookingReference || b.id;
  let cachedStartData = null;
  if (typeof window !== "undefined" && bookingKey) {
    try {
      const stored = localStorage.getItem("grab_trip_start_readings");
      if (stored) {
        const parsed = JSON.parse(stored);
        cachedStartData = parsed[bookingKey] || (b.id ? parsed[b.id] : null) || (b.bookingReference ? parsed[b.bookingReference] : null);
      }
    } catch (e) {}
  }

  let uiStatus = "Pending";
  let st = String(b.status || "").toUpperCase();
  // Never override already completed or cancelled trips
  if (st !== "COMPLETED" && st !== "CANCELLED" && cachedStartData && (st === "ASSIGNED_TO_VENDOR" || st === "CONFIRMED" || st === "ASSIGNED")) {
    st = "IN_TRANSIT";
  }

  if (st === "CONFIRMED") uiStatus = "Confirmed";
  else if (st === "ON_THE_WAY" || st === "IN_TRANSIT") uiStatus = "Active";
  else if (st === "COMPLETED") uiStatus = "Completed";
  else if (st === "CANCELLED" || st === "REASSIGN_REQUIRED") uiStatus = "Cancelled";
  else if (st === "ASSIGNED_TO_VENDOR") uiStatus = "Assigned";
  else if (st === "PENDING_ALLOCATION") uiStatus = "Pending";

  const pickup = b.pickupAddress ? `${b.pickupAddress}, ${b.pickupCity || ""}` : (b.pickupCity || "Pickup Location");
  const drop = b.dropAddress ? `${b.dropAddress}, ${b.dropCity || ""}` : (b.dropCity || "Destination");

  const spec = b.specialInstructions || "";

  // Parse Customer Selected Add-ons
  const hasExpressway = /Expressway Fastag/i.test(spec);
  const expresswayFee = Number(spec.match(/Expressway Fastag[^)]*₹(\d+)/i)?.[1]) || (hasExpressway ? 415 : 0);

  const hasLanguageChauffeur = /Language Chauffeur/i.test(spec);
  const chauffeurLanguage = (spec.match(/Language Chauffeur\s*\(([^)]+)\)/i)?.[1]?.trim()) || "English";
  const languageChauffeurFee = Number(spec.match(/Language Chauffeur[^)]*₹(\d+)/i)?.[1]) || (hasLanguageChauffeur ? 199 : 0);

  const hasLuggageCarrier = /Luggage Carrier/i.test(spec);
  const luggageCarrierFee = Number(spec.match(/Luggage Carrier[^)]*₹(\d+)/i)?.[1]) || (hasLuggageCarrier ? 249 : 0);

  const hasLessThan3Years = /Less than 3 years/i.test(spec);
  const lessThan3YearsFee = Number(spec.match(/Less than 3 years[^)]*₹(\d+)/i)?.[1]) || (hasLessThan3Years ? 299 : 0);

  const isPetFriendly = Boolean(
    b.isPetFriendly ||
    /🐾\s*Pet Friendly Cab/i.test(spec) ||
    /Pet Fee:/i.test(spec)
  );
  const petType = b.petType || (spec.match(/Pet Friendly Cab\s*\(([^×,)]+)/i)?.[1]?.trim()) || "Pet";
  const petCount = b.petCount || Number(spec.match(/([0-9]+)\s*,\s*Pet Fee/i)?.[1]) || 1;
  const petCharge = b.petCharge != null && Number(b.petCharge) > 0 
    ? Number(b.petCharge) 
    : (Number(spec.match(/Pet Fee:\s*₹?([0-9.]+)/i)?.[1]) || (isPetFriendly ? 350 : 0));

  const intermediateStops = b.stops || (spec.match(/Intermediate Stops:\s*([^|]+)/i)?.[1]?.trim()) || null;

  const addons = [];
  if (hasExpressway) {
    addons.push({
      id: "expressway",
      name: "Expressway FASTag Included",
      price: expresswayFee,
      emoji: "🛣️",
      desc: "Prepaid express highway fastag pass"
    });
  }
  if (hasLanguageChauffeur) {
    addons.push({
      id: "language_chauffeur",
      name: `Language Chauffeur (${chauffeurLanguage})`,
      price: languageChauffeurFee,
      emoji: "🗣️",
      desc: `Chauffeur fluent in ${chauffeurLanguage}`
    });
  }
  if (hasLuggageCarrier) {
    addons.push({
      id: "luggage_carrier",
      name: "Luggage / Roof Top Carrier",
      price: luggageCarrierFee,
      emoji: "🧳",
      desc: "Mounted carrier for extra luggage"
    });
  }
  if (hasLessThan3Years) {
    addons.push({
      id: "less_than_3_years",
      name: "Guaranteed Car < 3 Years Old",
      price: lessThan3YearsFee,
      emoji: "✨",
      desc: "Top condition latest model vehicle"
    });
  }
  if (isPetFriendly) {
    addons.push({
      id: "pet_friendly",
      name: `Pet Friendly Cab (${petType} × ${petCount})`,
      price: petCharge,
      emoji: "🐾",
      desc: "Seat protector & pet sanitation included"
    });
  }

  const addonsTotal = addons.reduce((sum, item) => sum + (item.price || 0), 0);

  return {
    id: b.bookingReference || b.id,
    rawId: b.id,
    reference: b.bookingReference || b.id,
    bookingReference: b.bookingReference || b.id,
    customer: {
      name: b.passengerName || b.customerName || "Customer",
      phone: b.passengerPhone || b.customerPhone || "N/A",
      email: b.customerEmail || ""
    },
    pickup: pickup.replace(/^[,\s]+|[,\s]+$/g, ""),
    drop: drop.replace(/^[,\s]+|[,\s]+$/g, ""),
    pickupCity: b.pickupCity,
    dropCity: b.dropCity,
    stops: b.stops || null,
    pickupDateTime: b.pickupDateTime,
    pickupDate: pickupDateStr || "Scheduled",
    tripType: b.tripType || "Outstation Trip",
    vehicleType: b.vehicleModel ? `${b.vehicleCategory || "Cab"} (${b.vehicleModel})` : (b.vehicleCategory || "Sedan/SUV"),
    vehicleId: b.vehicleId || null,
    vehicleNumber: b.vehicleNumber && b.vehicleNumber !== "Assigned by Fleet" ? b.vehicleNumber : null,
    hasVehicleAssigned: Boolean(b.vehicleNumber && b.vehicleNumber !== "Assigned by Fleet"),
    driverId: b.driverId || null,
    driverName: b.driverName && b.driverName !== "Assigned Chauffeur" ? b.driverName : null,
    hasDriverAssigned: Boolean(b.driverName && b.driverName !== "Assigned Chauffeur"),
    driverPhone: b.driverPhone && b.driverPhone !== "N/A" ? b.driverPhone : null,
    passengers: b.passengerCount || 4,
    distanceKm: (() => {
      if (b.distanceKm != null && !isNaN(Number(b.distanceKm)) && Number(b.distanceKm) > 0) {
        return Math.round(Number(b.distanceKm));
      }
      if (b.specialInstructions) {
        const m = b.specialInstructions.match(/Distance:\s*(\d+(\.\d+)?)\s*km/i);
        if (m) return Math.round(parseFloat(m[1]));
      }
      if (b.actualKm != null && Number(b.actualKm) > 0) return Math.round(Number(b.actualKm));
      return 250;
    })(),
    customerRouteKm: (() => {
      if (b.distanceKm != null && !isNaN(Number(b.distanceKm)) && Number(b.distanceKm) > 0) {
        return Math.round(Number(b.distanceKm));
      }
      if (b.specialInstructions) {
        const m = b.specialInstructions.match(/Distance:\s*(\d+(\.\d+)?)\s*km/i);
        if (m) return Math.round(parseFloat(m[1]));
      }
      if (b.actualKm != null && Number(b.actualKm) > 0) return Math.round(Number(b.actualKm));
      return null;
    })(),
    packageKm: (() => {
      if (b.specialInstructions) {
        const mPkg = b.specialInstructions.match(/Package:\s*(\d+)\s*(?:km|kms)/i);
        if (mPkg) return parseInt(mPkg[1], 10);
      }
      if (b.distanceKm != null && !isNaN(Number(b.distanceKm)) && Number(b.distanceKm) > 0) {
        return Math.round(Number(b.distanceKm));
      }
      if (b.specialInstructions) {
        const m = b.specialInstructions.match(/Distance:\s*(\d+(\.\d+)?)\s*km/i);
        if (m) return Math.round(parseFloat(m[1]));
      }
      return 250;
    })(),
    estimatedAmount: total,
    totalFare: total,
    advancePaid: advance,
    dueAmount: due,
    platformFee: platformFee,
    vendorNet: vendorNet,
    vendorPayout: vendorNet,
    vendorAcceptanceStatus: b.vendorAcceptanceStatus || null,
    status: uiStatus,
    rawStatus: st,
    paymentStatus: b.paymentStatus || (advance > 0 ? "Prepaid Advance" : "Pending"),
    rideOtp: (() => {
      if (b.rideOtp) return String(b.rideOtp);
      if (cachedStartData?.otp) return String(cachedStartData.otp);
      const digits = String(b.bookingReference || b.id || "7429").replace(/\D/g, "");
      if (digits.length >= 4) return digits.slice(-4);
      return "7429";
    })(),
    devBillingOtp: b.devBillingOtp ? String(b.devBillingOtp).trim() : null,
    specialInstructions: b.specialInstructions,
    vendorDeclineReason: b.vendorDeclineReason,
    startKm: b.startKm != null ? Number(b.startKm) : (cachedStartData?.startKm ? Number(cachedStartData.startKm) : null),
    rawStartOdometerProofUrl: b.startOdometerProofUrl || null,
    startOdometerProof: b.startOdometerProofUrl || cachedStartData?.odometerProof || null,
    startOdometerProofUrl: b.startOdometerProofUrl || cachedStartData?.odometerProof || null,
    endOdometerProofUrl: b.endOdometerProofUrl || null,
    paymentProofUrl: b.paymentProofUrl || null,
    endKm: b.endKm != null ? Number(b.endKm) : null,
    actualKm: b.actualKm != null ? Number(b.actualKm) : null,
    extraKm: b.extraKm != null ? Number(b.extraKm) : 0,
    extraKmRate: (() => {
      if (b.extraKmRate != null && !isNaN(Number(b.extraKmRate))) return Number(b.extraKmRate);
      if (b.specialInstructions) {
        const mRate = b.specialInstructions.match(/Rate:\s*₹?(\d+(\.\d+)?)/i);
        if (mRate) return parseFloat(mRate[1]);
      }
      return 14;
    })(),
    extraKmCharge: b.extraKmCharge != null ? Number(b.extraKmCharge) : 0,
    tollCharges: b.tollCharges != null ? Number(b.tollCharges) : 0,
    permitCharges: b.permitCharges != null ? Number(b.permitCharges) : 0,
    parkingCharges: b.parkingCharges != null ? Number(b.parkingCharges) : 0,
    driverAllowanceCharges: b.driverAllowanceCharges != null ? Number(b.driverAllowanceCharges) : 0,
    otherCharges: b.otherCharges != null ? Number(b.otherCharges) : 0,
    otherChargesNotes: b.otherChargesNotes || "",
    tripClosingNotes: b.tripClosingNotes || "",
    finalGst: b.finalGst != null ? Number(b.finalGst) : null,
    finalTotalFare: b.finalTotalFare != null ? Number(b.finalTotalFare) : null,
    invoiceNumber: b.invoiceNumber || (b.bookingReference ? `INV-${b.bookingReference.replace(/[^A-Za-z0-9]/g, "")}` : null),
    tripCompletedAt: b.tripCompletedAt || null,
    tripClosedBy: b.tripClosedBy || null,
    createdAt: b.createdAt,
    addons: addons,
    addonsTotal: addonsTotal,
    hasAddons: addons.length > 0,
    isPetFriendly: isPetFriendly,
    petType: petType,
    petCount: petCount,
    petCharge: petCharge,
    intermediateStops: intermediateStops
  };
}

function logApiError(msg, err) {
  const status = err?.response?.status;
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    console.warn(msg, err?.response?.data?.message || err?.message || err);
  } else {
    console.error(msg, err);
  }
}

export const vendorApi = {
  // --- Dashboard ---
  getDashboard: async () => {
    try {
      const res = await axiosClient.get("/api/vendor/dashboard");
      return res.data?.data || null;
    } catch (err) {
      logApiError("vendorApi.getDashboard error:", err);
      throw err;
    }
  },

  // --- Profile ---
  getProfile: async () => {
    try {
      const res = await axiosClient.get("/api/vendor/profile");
      return res.data?.data || null;
    } catch (err) {
      logApiError("vendorApi.getProfile error:", err);
      throw err;
    }
  },

  updateProfile: async (payload) => {
    try {
      const res = await axiosClient.put("/api/vendor/profile", payload);
      const data = res.data?.data;
      if (data?.accessToken || data?.token) {
        const freshToken = data.accessToken || data.token;
        if (typeof window !== "undefined") {
          localStorage.setItem("grabrentals_vendor_token", freshToken);
          const raw = localStorage.getItem("grabrentals_vendor_session");
          if (raw) {
            try {
              const session = JSON.parse(raw);
              session.token = freshToken;
              if (payload?.email) session.email = payload.email;
              if (payload?.name) session.name = payload.name;
              localStorage.setItem("grabrentals_vendor_session", JSON.stringify(session));
            } catch (ignored) {}
          }
        }
      }
      return data || null;
    } catch (err) {
      console.warn("vendorApi.updateProfile notice:", err?.response?.data?.message || err.message || err);
      throw err;
    }
  },

  changePassword: async ({ currentPassword, newPassword }) => {
    try {
      const res = await axiosClient.put("/api/vendor/change-password", {
        currentPassword: currentPassword ? String(currentPassword).trim() : undefined,
        newPassword: String(newPassword).trim(),
      });
      return res.data;
    } catch (err) {
      console.warn("vendorApi.changePassword notice:", err?.response?.data || err?.message);
      throw err;
    }
  },

  // --- Vehicles ---
  getVehicles: async () => {
    try {
      const res = await axiosClient.get("/api/vendor/vehicles");
      return Array.isArray(res.data?.data) ? res.data.data : [];
    } catch (err) {
      logApiError("vendorApi.getVehicles error:", err);
      return [];
    }
  },

  getVehicleById: async (id) => {
    try {
      const res = await axiosClient.get(`/api/vendor/vehicles/${id}`);
      return res.data?.data || null;
    } catch (err) {
      logApiError(`vendorApi.getVehicleById(${id}) error:`, err);
      throw err;
    }
  },

  checkPlateAvailability: async (plate) => {
    try {
      const res = await axiosClient.get(`/api/vehicles/check-plate?plate=${encodeURIComponent(plate)}`);
      return res.data?.data || null;
    } catch (err) {
      console.warn("vendorApi.checkPlateAvailability error:", err);
      return null;
    }
  },

  createVehicle: async (data) => {
    try {
      const res = await axiosClient.post("/api/vendor/vehicles", data);
      return res.data?.data || null;
    } catch (err) {
      console.warn("vendorApi.createVehicle notice:", err?.response?.data || err?.message);
      throw err;
    }
  },

  updateVehicle: async (id, data) => {
    try {
      const res = await axiosClient.put(`/api/vendor/vehicles/${id}`, data);
      return res.data?.data || null;
    } catch (err) {
      logApiError(`vendorApi.updateVehicle(${id}) error:`, err);
      throw err;
    }
  },

  updateVehicleStatus: async (id, status) => {
    try {
      const res = await axiosClient.patch(`/api/vendor/vehicles/${id}/status?status=${status}`);
      return res.data?.data || null;
    } catch (err) {
      logApiError(`vendorApi.updateVehicleStatus(${id}) error:`, err);
      throw err;
    }
  },

  deleteVehicle: async (id) => {
    try {
      const res = await axiosClient.delete(`/api/vendor/vehicles/${id}`);
      return res.data;
    } catch (err) {
      logApiError(`vendorApi.deleteVehicle(${id}) error:`, err);
      throw err;
    }
  },

  // --- Drivers ---
  getDrivers: async () => {
    try {
      const res = await axiosClient.get("/api/vendor/drivers");
      return Array.isArray(res.data?.data) ? res.data.data : [];
    } catch (err) {
      logApiError("vendorApi.getDrivers error:", err);
      return [];
    }
  },

  getDriverById: async (id) => {
    try {
      const res = await axiosClient.get(`/api/vendor/drivers/${id}`);
      return res.data?.data || null;
    } catch (err) {
      logApiError(`vendorApi.getDriverById(${id}) error:`, err);
      throw err;
    }
  },

  createDriver: async (data) => {
    try {
      const res = await axiosClient.post("/api/vendor/drivers", data);
      return res.data?.data || null;
    } catch (err) {
      console.warn("vendorApi.createDriver notice:", err?.response?.data || err?.message);
      throw err;
    }
  },

  updateDriver: async (id, data) => {
    try {
      const res = await axiosClient.put(`/api/vendor/drivers/${id}`, data);
      return res.data?.data || null;
    } catch (err) {
      logApiError(`vendorApi.updateDriver(${id}) error:`, err);
      throw err;
    }
  },

  deleteDriver: async (id) => {
    try {
      const res = await axiosClient.delete(`/api/vendor/drivers/${id}`);
      return res.data;
    } catch (err) {
      logApiError(`vendorApi.deleteDriver(${id}) error:`, err);
      throw err;
    }
  },

  // --- Bookings ---
  getBookings: async (status) => {
    try {
      const url = status ? `/api/vendor/bookings?status=${status}` : "/api/vendor/bookings";
      const res = await axiosClient.get(url);
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      return list.map(normalizeBooking);
    } catch (err) {
      logApiError("vendorApi.getBookings error:", err);
      return [];
    }
  },

  getBookingRequests: async () => {
    try {
      const res = await axiosClient.get("/api/vendor/bookings/requests");
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      return list.map(normalizeBooking);
    } catch (err) {
      logApiError("vendorApi.getBookingRequests error:", err);
      return [];
    }
  },

  getMyAcceptances: async () => {
    try {
      const res = await axiosClient.get("/api/vendor/bookings/my-acceptances");
      return Array.isArray(res.data?.data) ? res.data.data : [];
    } catch (err) {
      logApiError("vendorApi.getMyAcceptances error:", err);
      return [];
    }
  },

  syncStartProof: async (idOrRef, proofUrl, startKm, status) => {
    if (!proofUrl) return;
    try {
      await axiosClient.patch(`/api/vendor/bookings/${idOrRef}/status`, {
        status: status || undefined,
        startKm: startKm ? Number(startKm) : undefined,
        startOdometerProofUrl: proofUrl
      });
    } catch (e) {
      console.warn("Could not sync start proof to server:", e);
    }
  },

  getBookingById: async (idOrRef) => {
    try {
      const res = await axiosClient.get(`/api/vendor/bookings/${idOrRef}`);
      const raw = res.data?.data;
      const normalized = normalizeBooking(raw);

      // Auto-sync start odometer proof from browser cache to server if missing in database
      if (raw && !raw.startOdometerProofUrl && normalized?.startOdometerProof) {
        axiosClient.patch(`/api/vendor/bookings/${idOrRef}/status`, {
          status: raw.status,
          startKm: normalized.startKm,
          startOdometerProofUrl: normalized.startOdometerProof
        }).catch(e => console.warn("Auto-syncing start odometer proof to server:", e));
      }

      return normalized;
    } catch (err) {
      logApiError(`vendorApi.getBookingById(${idOrRef}) error:`, err);
      // Fallback: look up in list
      try {
        const all = await vendorApi.getBookings();
        const found = all.find(b => b.id === idOrRef || b.rawId === idOrRef || b.bookingReference === idOrRef);
        if (found) return found;
      } catch (inner) {
        logApiError("Fallback lookup failed:", inner);
      }
      throw err;
    }
  },

  assignDriver: async (bookingIdOrRef, driverId) => {
    try {
      const res = await axiosClient.post(`/api/vendor/bookings/${bookingIdOrRef}/assign-driver`, { driverId });
      return normalizeBooking(res.data?.data || res.data);
    } catch (err) {
      logApiError(`vendorApi.assignDriver(${bookingIdOrRef}) error:`, err);
      throw err;
    }
  },

  acceptBooking: async (bookingId, driverId = null) => {
    try {
      const payload = driverId ? { driverId } : {};
      const res = await axiosClient.post(`/api/vendor/bookings/${bookingId}/accept`, payload);
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError(`vendorApi.acceptBooking(${bookingId}) error:`, err);
      throw err;
    }
  },

  declineBooking: async (bookingId, reason) => {
    try {
      const res = await axiosClient.post(`/api/vendor/bookings/${bookingId}/decline`, { reason: reason || "Vehicle unavailable" });
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError(`vendorApi.declineBooking(${bookingId}) error:`, err);
      throw err;
    }
  },

  startRide: async (idOrRef, { startKm, odometerProof, otp }) => {
    // 1. Cache in browser storage for persistence
    if (typeof window !== "undefined") {
      try {
        const key = "grab_trip_start_readings";
        const current = JSON.parse(localStorage.getItem(key) || "{}");
        current[idOrRef] = {
          startKm: Number(startKm),
          odometerProof: odometerProof || null,
          otp: otp || null,
          startedAt: new Date().toISOString()
        };
        localStorage.setItem(key, JSON.stringify(current));
      } catch (e) {
        console.warn("Could not save start reading locally", e);
      }
    }

    // 2. Dispatch status update to backend
    try {
      const res = await axiosClient.patch(`/api/vendor/bookings/${idOrRef}/status`, {
        status: "IN_TRANSIT",
        startKm: Number(startKm),
        startOdometerProofUrl: odometerProof || null,
        milestoneText: `Ride started at Odometer ${startKm} KM`
      });
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError(`vendorApi.startRide(${idOrRef}) error:`, err);
      return {
        id: idOrRef,
        bookingReference: idOrRef,
        status: "Active",
        rawStatus: "IN_TRANSIT",
        startKm: Number(startKm)
      };
    }
  },

  completeTrip: async (idOrRef, tripClosingData) => {
    if (typeof window !== "undefined") {
      try {
        const key = "grab_trip_start_readings";
        const current = JSON.parse(localStorage.getItem(key) || "{}");
        delete current[idOrRef];
        if (tripClosingData?.bookingReference) delete current[tripClosingData.bookingReference];
        localStorage.setItem(key, JSON.stringify(current));
      } catch (e) {}
    }
    try {
      const res = await axiosClient.post(`/api/vendor/bookings/${idOrRef}/complete-trip`, tripClosingData);
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError(`vendorApi.completeTrip(${idOrRef}) error:`, err);
      throw err;
    }
  },

  // --- Dynamic Documents Generator ---
  getDocuments: async () => {
    try {
      const [vehiclesRes, driversRes] = await Promise.all([
        vendorApi.getVehicles(),
        vendorApi.getDrivers()
      ]);

      let onboarding = null;
      if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem("grabrentals_vendor_onboarding");
          if (raw) onboarding = JSON.parse(raw);
        } catch (ignored) {}
      }

      const docs = [];
      let docIdx = 1;

      vehiclesRes.forEach(v => {
        // 1. Vehicle Registration Certificate (RC)
        if (v.rcDocumentUrl || v.vehicleNumber || onboarding?.rcDocument) {
          docs.push({
            id: `DOC-RC-${v.id ? v.id.slice(0, 6) : docIdx++}`,
            name: "Vehicle Registration Certificate (RC)",
            target: `${v.model || "Vehicle"} (${v.vehicleNumber})`,
            type: "Vehicle RC",
            expiryDate: v.rcExpiry || onboarding?.rcExpiry || "2029-01-01",
            daysRemaining: 1800,
            status: "Verified",
            fileUrl: v.rcDocumentUrl || onboarding?.rcDocument || null,
            fileSize: "2.4 MB PDF"
          });
        }

        // 2. Commercial Comprehensive Insurance
        if (v.insuranceDocumentUrl || v.insuranceExpiry || onboarding?.insuranceDocument) {
          const expiryDate = v.insuranceExpiry || onboarding?.insuranceExpiry || "2029-01-01";
          const daysRemaining = Math.max(0, Math.ceil((new Date(expiryDate) - new Date()) / (1000 * 60 * 60 * 24)));
          docs.push({
            id: `DOC-INS-${v.id ? v.id.slice(0, 6) : docIdx++}`,
            name: "Commercial Comprehensive Insurance",
            target: `${v.model || "Vehicle"} (${v.vehicleNumber})`,
            type: "Insurance",
            expiryDate: expiryDate,
            daysRemaining: daysRemaining,
            status: daysRemaining < 30 ? "Expiring Soon" : "Verified",
            fileUrl: v.insuranceDocumentUrl || onboarding?.insuranceDocument || null,
            fileSize: "1.8 MB PDF"
          });
        }

        // 3. Vehicle Fitness Certificate (FC)
        if (v.fitnessDocumentUrl || v.fitnessExpiry || onboarding?.fitnessDocument) {
          const expiryDate = v.fitnessExpiry || onboarding?.fitnessExpiry || "2029-01-01";
          const daysRemaining = Math.max(0, Math.ceil((new Date(expiryDate) - new Date()) / (1000 * 60 * 60 * 24)));
          docs.push({
            id: `DOC-FC-${v.id ? v.id.slice(0, 6) : docIdx++}`,
            name: "Vehicle Fitness Certificate (FC)",
            target: `${v.model || "Vehicle"} (${v.vehicleNumber})`,
            type: "Fitness (FC)",
            expiryDate: expiryDate,
            daysRemaining: daysRemaining,
            status: daysRemaining < 30 ? "Expiring Soon" : "Verified",
            fileUrl: v.fitnessDocumentUrl || onboarding?.fitnessDocument || null,
            fileSize: "1.5 MB PDF"
          });
        }

        // 4. All India Tourist Permit (AITP)
        if (v.permitDocumentUrl || v.permitExpiry || onboarding?.permitDocument) {
          const expiryDate = v.permitExpiry || onboarding?.permitExpiry || "2029-01-01";
          const daysRemaining = Math.max(0, Math.ceil((new Date(expiryDate) - new Date()) / (1000 * 60 * 60 * 24)));
          docs.push({
            id: `DOC-PER-${v.id ? v.id.slice(0, 6) : docIdx++}`,
            name: "All India Tourist Permit (AITP)",
            target: `${v.model || "Vehicle"} (${v.vehicleNumber})`,
            type: "Permit",
            expiryDate: expiryDate,
            daysRemaining: daysRemaining,
            status: daysRemaining < 30 ? "Expiring Soon" : "Verified",
            fileUrl: v.permitDocumentUrl || onboarding?.permitDocument || null,
            fileSize: "1.2 MB PDF"
          });
        }
      });

      // 5. Commercial Chauffeur Driving License
      driversRes.forEach(d => {
        const expiryDate = d.licenseExpiry || onboarding?.driverLicenseExpiry || "2029-01-01";
        const daysRemaining = Math.max(0, Math.ceil((new Date(expiryDate) - new Date()) / (1000 * 60 * 60 * 24)));
        docs.push({
          id: `DOC-LIC-${d.id ? d.id.slice(0, 6) : docIdx++}`,
          name: "Commercial Chauffeur Driving License",
          target: `Driver: ${d.name} (${d.licenseNumber || "Commercial"})`,
          type: "Driver License",
          expiryDate: expiryDate,
          daysRemaining: daysRemaining,
          status: daysRemaining < 30 ? "Expiring Soon" : "Verified",
          fileUrl: d.licenseDocumentUrl || onboarding?.driverLicenseDocument || null,
          fileSize: "980 KB JPG"
        });
      });

      return docs;
    } catch (err) {
      console.warn("vendorApi.getDocuments notice:", err);
      return [];
    }
  },

  // --- Dynamic Notifications Generator ---
  getNotifications: async () => {
    try {
      const [requests, bookings, acceptances] = await Promise.all([
        vendorApi.getBookingRequests(),
        vendorApi.getBookings(),
        vendorApi.getMyAcceptances(),
      ]);

      const notifs = [];
      const seenRefs = new Set();

      requests.forEach((req, idx) => {
        const ref = req.bookingReference || req.id;
        if (ref) seenRefs.add(ref);
        const payoutStr = `₹${Number(req.vendorNet || req.vendorPayout || 0).toLocaleString("en-IN")}`;
        const route = `${req.pickupCity || "Pickup"} ➔ ${req.dropCity || "Destination"}`;

        if (req.vendorAcceptanceStatus === "ACCEPTED") {
          notifs.push({
            id: `NOTIF-REQ-${req.id || idx}`,
            title: `Accepted: ${route}`,
            message: `Booking #${ref} (Payout: ${payoutStr}) accepted — awaiting Admin vehicle assignment.`,
            statusBadge: "Accepted",
            category: "booking",
            time: "Awaiting Admin",
            read: true,
            actionUrl: "/vendor/bookings/requests",
          });
        } else if (req.vendorAcceptanceStatus === "ASSIGNED") {
          notifs.push({
            id: `NOTIF-REQ-${req.id || idx}`,
            title: `Assigned to You: ${route}`,
            message: `Booking #${ref} (Payout: ${payoutStr}) is assigned to you. Please appoint a chauffeur.`,
            statusBadge: "Assigned",
            category: "booking",
            time: "Action needed",
            read: false,
            actionUrl: "/vendor/bookings/requests",
          });
        } else {
          notifs.push({
            id: `NOTIF-REQ-${req.id || idx}`,
            title: `New Booking Request: ${route}`,
            message: `Booking #${ref} • Vendor Payout: ${payoutStr}.`,
            statusBadge: "Open",
            category: "booking",
            time: "Just now",
            read: false,
            actionUrl: "/vendor/bookings/requests",
          });
        }
      });

      acceptances.forEach((acc, idx) => {
        const ref = acc.bookingReference;
        if (!ref || seenRefs.has(ref)) return;
        const st = String(acc.status || "").toUpperCase();
        if (!["DECLINED", "NOT_SELECTED", "ACCEPTED", "SELECTED"].includes(st)) return;
        seenRefs.add(ref);
        const route = `${acc.pickupCity || "Pickup"} ➔ ${acc.dropCity || "Destination"}`;
        const payoutStr = `₹${Number(acc.vendorPayout || 0).toLocaleString("en-IN")}`;

        if (st === "DECLINED") {
          notifs.push({
            id: `NOTIF-ACC-${acc.id || idx}`,
            title: `Declined: ${route}`,
            message: `You declined booking #${ref} (Payout: ${payoutStr}).`,
            statusBadge: "Declined",
            category: "booking",
            time: "Declined",
            read: true,
            actionUrl: "/vendor/bookings/requests",
          });
        } else if (st === "NOT_SELECTED") {
          notifs.push({
            id: `NOTIF-ACC-${acc.id || idx}`,
            title: `Not Selected: ${route}`,
            message: `Booking #${ref} was assigned to another partner.`,
            statusBadge: "Not Selected",
            category: "booking",
            time: "Closed",
            read: true,
            actionUrl: "/vendor/bookings",
          });
        } else if (st === "SELECTED") {
          notifs.push({
            id: `NOTIF-ACC-${acc.id || idx}`,
            title: `Selected & Assigned: ${route}`,
            message: `You were selected for booking #${ref} (Payout: ${payoutStr}).`,
            statusBadge: "Assigned",
            category: "booking",
            time: "Assigned",
            read: false,
            actionUrl: "/vendor/bookings/assigned",
          });
        }
      });

      bookings.slice(0, 3).forEach((b, idx) => {
        if (b.status === "Active") {
          notifs.push({
            id: `NOTIF-ACT-${b.id || idx}`,
            title: `Trip Active: ${b.pickupCity} ➔ ${b.dropCity}`,
            message: `Chauffeur ${b.driverName} is on trip #${b.bookingReference} aboard ${b.vehicleNumber}.`,
            statusBadge: "Active",
            category: "trip",
            time: "In progress",
            read: true,
            actionUrl: "/vendor/trips/active",
          });
        } else if (b.status === "Confirmed") {
          notifs.push({
            id: `NOTIF-CNF-${b.id || idx}`,
            title: `Confirmed Booking #${b.bookingReference}`,
            message: `Scheduled pickup on ${b.pickupDate}. OTP: ${b.rideOtp || "Pending dispatch"}.`,
            statusBadge: "Confirmed",
            category: "booking",
            time: "Today",
            read: false,
            actionUrl: `/vendor/bookings/${b.id}`,
          });
        }
      });

      return notifs;
    } catch (err) {
      logApiError("vendorApi.getNotifications error:", err);
      return [];
    }
  }
};

export const driverApi = {
  getTrips: async (status) => {
    try {
      const url = status ? `/api/driver/trips?status=${status}` : `/api/driver/trips`;
      const res = await axiosClient.get(url);
      const list = res.data?.data || [];
      return Array.isArray(list) ? list.map(normalizeBooking) : [];
    } catch (err) {
      logApiError("driverApi.getTrips error:", err);
      return [];
    }
  },

  getTripById: async (idOrRef) => {
    try {
      const res = await axiosClient.get(`/api/driver/trips/${idOrRef}`);
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError("driverApi.getTripById error:", err);
      throw err;
    }
  },

  updateStatus: async (idOrRef, statusData) => {
    try {
      const res = await axiosClient.patch(`/api/driver/trips/${idOrRef}/status`, statusData);
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError("driverApi.updateStatus error:", err);
      throw err;
    }
  },

  sendStartOtp: async (idOrRef, startKm) => {
    try {
      const res = await axiosClient.post(`/api/driver/trips/${idOrRef}/send-start-otp`, { startKm: Number(startKm) || 0 });
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError("driverApi.sendStartOtp error:", err);
      throw err;
    }
  },

  verifyStartOtp: async (idOrRef, otp, startKm, startOdometerProofUrl) => {
    try {
      const payload = { otp: String(otp).trim() };
      if (startKm != null && !isNaN(Number(startKm))) {
        payload.startKm = Number(startKm);
      }
      if (startOdometerProofUrl) {
        payload.startOdometerProofUrl = startOdometerProofUrl;
      }
      const res = await axiosClient.post(`/api/driver/trips/${idOrRef}/verify-start-otp`, payload);
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError("driverApi.verifyStartOtp error:", err);
      throw err;
    }
  },

  sendBillingOtp: async (idOrRef, endKm) => {
    try {
      const res = await axiosClient.post(`/api/driver/trips/${idOrRef}/send-billing-otp`, { endKm: Number(endKm) || 0 });
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError("driverApi.sendBillingOtp error:", err);
      throw err;
    }
  },

  verifyBillingOtp: async (idOrRef, otp) => {
    try {
      const res = await axiosClient.post(`/api/driver/trips/${idOrRef}/verify-billing-otp`, { otp: String(otp).trim() });
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError("driverApi.verifyBillingOtp error:", err);
      throw err;
    }
  },

  completeTrip: async (idOrRef, closingData) => {
    if (typeof window !== "undefined") {
      try {
        const key = "grab_trip_start_readings";
        const current = JSON.parse(localStorage.getItem(key) || "{}");
        delete current[idOrRef];
        if (closingData?.bookingReference) delete current[closingData.bookingReference];
        localStorage.setItem(key, JSON.stringify(current));
      } catch (e) {}
    }
    try {
      const res = await axiosClient.post(`/api/driver/trips/${idOrRef}/complete-trip`, closingData);
      return normalizeBooking(res.data?.data);
    } catch (err) {
      logApiError("driverApi.completeTrip error:", err);
      throw err;
    }
  },

  getProfile: async () => {
    try {
      const res = await axiosClient.get(`/api/driver/trips/profile`);
      return res.data?.data || null;
    } catch (err) {
      logApiError("driverApi.getProfile error:", err);
      return null;
    }
  }
};
