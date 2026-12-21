import { simulateLatency, createApiResponse } from "./api";
import axiosClient from "./axiosClient";
import {
  initialVendors,
  initialVehicles,
  initialDrivers,
  initialBookings,
  pricingMatrix,
  refundRequests,
  complaintsList,
  auditLogs,
  platformLocations,
  platformServices,
  initialReviews,
} from "./mockData";

let vendors = [...initialVendors];
let pricing = [...pricingMatrix];
let refunds = [...refundRequests];
let complaints = [...complaintsList];
let logs = [...auditLogs];

const DB_USERS_CACHE_KEY = "grabrentals_db_users_cache";

export const adminApi = {
  getCachedUsers() {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(DB_USERS_CACHE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  // === ALL USERS DIRECTORY CONNECTED DIRECTLY TO POSTGRESQL BACKEND VIA AXIOS ===
  async getAllUsers() {
    try {
      const response = await axiosClient.get("/api/admin/users");
      const json = response.data;

      if (json.success && Array.isArray(json.data)) {
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(DB_USERS_CACHE_KEY, JSON.stringify(json.data));
          } catch { }
        }
        return {
          success: true,
          source: "backend",
          url: `${axiosClient.defaults.baseURL}/api/admin/users`,
          message: "Users retrieved successfully",
          data: json.data,
        };
      }
      throw new Error(json.message || "Invalid response format from database");
    } catch (err) {
      if (err.response?.status === 401) {
        return { success: false, source: "unauthorized", data: [] };
      }
      const msg = err.response?.data?.message || err.message;
      console.warn("Backend database request failed for getAllUsers:", msg);
      const cached = this.getCachedUsers();
      if (cached.length > 0) {
        return {
          success: true,
          source: "cache",
          data: cached,
          error: msg,
        };
      }
      return {
        success: false,
        source: "backend",
        url: `${axiosClient.defaults.baseURL}/api/admin/users`,
        error: msg,
        data: [],
      };
    }
  },

  async updateUserStatus(id, newStatus) {
    try {
      const response = await axiosClient.patch(`/api/admin/users/${id}/status`, {
        status: newStatus,
      });

      const data = response.data.data;
      if (data) {
        this.logSecurityEvent({
          userId: data.email || String(id),
          userName: data.name || "User",
          userRole: data.role || "MEMBER",
          event: "USER_STATUS_CHANGE",
          status: newStatus === "BLOCKED" ? "WARNING" : "SUCCESS",
          details: `Account status updated to ${newStatus}`,
        });
      }

      return {
        success: true,
        source: "backend",
        message: "User status updated successfully",
        data: response.data.data,
      };
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      throw new Error(msg);
    }
  },

  async updateUser(id, updateData) {
    try {
      let response;
      try {
        response = await axiosClient.put(`/api/admin/users/${id}`, updateData);
      } catch (err) {
        if (err.response?.status === 405) {
          response = await axiosClient.patch(`/api/admin/users/${id}`, updateData);
        } else {
          throw err;
        }
      }
      const updated = response.data?.data;

      if (updated && typeof window !== "undefined") {
        try {
          const cached = this.getCachedUsers();
          const next = cached.map((u) => (u.id === id ? { ...u, ...updated } : u));
          localStorage.setItem(DB_USERS_CACHE_KEY, JSON.stringify(next));

          this.logSecurityEvent({
            userId: updated.email || String(id),
            userName: updated.name || "User",
            userRole: updated.role || "MEMBER",
            event: "USER_UPDATED",
            status: "SUCCESS",
            details: `Updated details for ${updated.name} (${updated.email})`,
          });
        } catch { }
      }

      return {
        success: true,
        source: "backend",
        message: response.data?.message || "User updated successfully",
        data: updated,
      };
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      throw new Error(msg);
    }
  },

  async deleteUser(id) {
    try {
      const response = await axiosClient.delete(`/api/admin/users/${id}`);

      if (typeof window !== "undefined") {
        try {
          const cached = this.getCachedUsers();
          const next = cached.filter((u) => u.id !== id);
          localStorage.setItem(DB_USERS_CACHE_KEY, JSON.stringify(next));

          this.logSecurityEvent({
            userId: String(id),
            userName: "User",
            userRole: "MEMBER",
            event: "USER_DELETED",
            status: "WARNING",
            details: `Admin deleted user account (${id})`,
          });
        } catch { }
      }

      return {
        success: true,
        source: "backend",
        message: response.data?.message || "User deleted successfully",
      };
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      throw new Error(msg);
    }
  },

  async getUserById(id) {
    try {
      const response = await axiosClient.get(`/api/admin/users/${id}`);
      return { success: true, source: "backend", data: response.data.data };
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      throw new Error(msg);
    }
  },

  async createUser(userData) {
    try {
      const {
        role,
        name,
        email,
        phone,
        password,
        businessName,
        hubLocation,
        alternatePhone,
        city,
        address,
        businessType,
        tradeName,
        gstin,
        pan,
        state,
        pincode,
        bankName,
        accountNumber,
        ifsc,
        branch,
        fleetModel,
        fleetSize,
        ownsBusiness,
        idProofDocumentUrl,
        addressProofDocumentUrl,
        businessProofDocumentUrl,
        gstDocumentUrl,
        panDocumentUrl,
        vehicleNumber,
        vehicleModel,
        vehicleCategory,
        seatingCapacity,
        fuelType,
        driverLicenseNumber,
        status = "ACTIVE",
      } = userData;

      let endpoint = "/api/admin/users/vendor";
      let payload = {
        name,
        email,
        phone,
        password,
        businessName: businessName || `${name} Travels`,
        alternatePhone,
        city: city || hubLocation,
        address,
        businessType,
        tradeName: tradeName || businessName,
        gstin,
        pan,
        state,
        pincode,
        bankName,
        accountNumber,
        ifsc,
        branch,
        fleetModel,
        fleetSize: fleetSize ? Number(fleetSize) : 1,
        ownsBusiness,
        idProofDocumentUrl,
        addressProofDocumentUrl,
        businessProofDocumentUrl,
        gstDocumentUrl,
        panDocumentUrl,
        vehicleNumber,
        vehicleModel,
        vehicleCategory,
        seatingCapacity: seatingCapacity ? Number(seatingCapacity) : null,
        fuelType,
        driverLicenseNumber,
        status,
      };

      if (role === "OPERATIONS") {
        endpoint = "/api/admin/users/operations";
        payload = {
          name,
          email,
          phone,
          password,
          hubLocation: hubLocation || businessName || "Central Dispatch Hub",
        };
      } else if (role === "CUSTOMER") {
        endpoint = "/api/auth/register/customer";
        payload = {
          name,
          email,
          phone,
          password,
        };
      }

      let response;
      try {
        response = await axiosClient.post(endpoint, payload);
      } catch (err) {
        if (endpoint === "/api/admin/users/vendor" && (err.response?.status === 404 || err.response?.status === 405)) {
          response = await axiosClient.post("/api/admin/users/fleet", payload);
        } else {
          throw err;
        }
      }
      const created = response.data?.data;

      if (created && typeof window !== "undefined") {
        try {
          const cached = this.getCachedUsers();
          const updated = [created, ...cached.filter((u) => u.id !== created.id)];
          localStorage.setItem(DB_USERS_CACHE_KEY, JSON.stringify(updated));

          this.logSecurityEvent({
            userId: created.email || email,
            userName: created.name || name,
            userRole: created.role || role,
            event: "USER_PROVISIONED",
            status: "SUCCESS",
            details: `Provisioned new ${created.role || role} account for ${created.name || name} (${created.email || email})`,
          });
        } catch { }
      }

      return {
        success: true,
        source: "backend",
        message: response.data?.message || "User created successfully",
        data: created,
      };
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      throw new Error(msg);
    }
  },

  // === PLATFORM GOVERNANCE METRICS & MODULES ===
  async getKPIs() {
    await simulateLatency();
    const totalRevenue = initialBookings.reduce(
      (acc, curr) => acc + (curr.status !== "CANCELLED" ? curr.fare : 0),
      0
    );
    const vendorsRes = await this.getVendors();
    const liveVendors = vendorsRes.success && Array.isArray(vendorsRes.data) ? vendorsRes.data : [];
    const activeVendors = liveVendors.filter((v) => v.status === "APPROVED").length;
    const pendingVendorApprovals = liveVendors.filter((v) => v.status === "PENDING_APPROVAL" || v.status === "PENDING").length;
    const totalFleet = initialVehicles.length;
    const pendingRefunds = refunds.filter((r) => r.status === "PROCESSING").length;

    const usersRes = await this.getAllUsers();
    const liveUsers = usersRes.success && Array.isArray(usersRes.data) ? usersRes.data : [];
    const dbCustomerCount = liveUsers.filter((u) => u.role === "CUSTOMER").length;

    return createApiResponse({
      totalRevenue: totalRevenue + 342000,
      activeBookings: initialBookings.filter((b) => ["ASSIGNED", "EN_ROUTE"].includes(b.status)).length,
      totalCustomers: dbCustomerCount,
      activeVendors,
      pendingVendorApprovals,
      totalFleet,
      pendingRefunds,
      growthRateMoM: "+18.2%",
    });
  },

  async getCustomers() {
    const res = await this.getAllUsers();
    if (res.success && Array.isArray(res.data)) {
      const dbCusts = res.data
        .filter((u) => u.role === "CUSTOMER")
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone || "—",
          city: "India",
          totalBookings: 0,
          totalSpent: 0,
          status: u.status,
          joinedDate: u.createdAt ? u.createdAt.slice(0, 10) : "2025-01-01",
        }));
      return createApiResponse(dbCusts);
    }
    return createApiResponse([]);
  },

  async getCustomerById(id) {
    const userRes = await this.getUserById(id);
    if (!userRes.success || !userRes.data) throw new Error("Customer not found in database");
    const cust = userRes.data;
    const custBookings = initialBookings.filter((b) => b.customerEmail === cust.email);
    return createApiResponse({
      id: cust.id,
      name: cust.name,
      email: cust.email,
      phone: cust.phone || "—",
      city: "India",
      status: cust.status,
      joinedDate: cust.createdAt ? cust.createdAt.slice(0, 10) : "2025-01-01",
      bookings: custBookings,
    });
  },

  async toggleCustomerStatus(id) {
    const userRes = await this.getUserById(id);
    if (!userRes.success || !userRes.data) throw new Error("Customer not found");
    const nextStatus = userRes.data.status === "ACTIVE" ? "BLOCKED" : "ACTIVE";
    const updateRes = await this.updateUserStatus(id, nextStatus);
    return createApiResponse(updateRes.data, "Customer status updated in database");
  },

  async getVendors() {
    try {
      const response = await axiosClient.get("/api/admin/vendors");
      if (response.data?.success && Array.isArray(response.data.data)) {
        const mapped = response.data.data.map((v) => {
          const isPending = v.status === "PENDING" || v.status === "PENDING_APPROVAL";
          const isApproved = v.status === "ACTIVE" || v.status === "APPROVED";
          return {
            ...v,
            name: v.name || v.businessName || "Vendor Partner",
            businessName: v.businessName || v.name,
            contactPerson: v.contactPerson || v.name,
            ownerName: v.ownerName || v.name,
            fleetCount: Number(v.fleetCount ?? v.vehiclesCount ?? 0),
            driverCount: Number(v.driverCount ?? v.driversCount ?? 0),
            vehiclesCount: Number(v.fleetCount ?? v.vehiclesCount ?? 0),
            driversCount: Number(v.driverCount ?? v.driversCount ?? 0),
            rating: v.rating != null ? Number(v.rating) : 5.0,
            gstStatus: isApproved ? "Verified Active" : (v.status === "INACTIVE" ? "Deactivated" : "Pending Verification"),
            status: isPending ? "PENDING_APPROVAL" : (v.status === "INACTIVE" ? "INACTIVE" : "ACTIVE"),
            rawStatus: v.status,
            createdAt: v.createdAt || null,
            joinedDate: v.joinedDate || (v.createdAt ? new Date(v.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : "Recently"),
          };
        });
        return createApiResponse(mapped);
      }
    } catch (err) {
      console.warn("Direct /api/admin/vendors call failed, falling back to users list:", err.message);
    }

    try {
      const res = await this.getAllUsers();
      if (res.success && Array.isArray(res.data)) {
        const liveVendors = res.data
          .filter((u) => u.role === "FLEET" || u.role === "VENDOR")
          .map((u) => {
            const isPending = u.status === "PENDING" || u.status === "PENDING_APPROVAL";
            const isApproved = u.status === "ACTIVE" || u.status === "APPROVED";
            return {
              id: u.id,
              name: u.businessName || u.name || "Vendor Partner",
              businessName: u.businessName || u.name,
              contactPerson: u.name,
              ownerName: u.name,
              email: u.email,
              phone: u.phone || "—",
              alternatePhone: u.alternatePhone || u.alternateNumber || "—",
              city: u.hubLocation || "Primary Hub",
              fleetCount: u.fleetSize || u.fleetCount || 0,
              driverCount: u.driverCount || u.fleetSize || 0,
              vehiclesCount: u.fleetSize || u.fleetCount || 0,
              driversCount: u.driverCount || u.fleetSize || 0,
              rating: 5.0,
              createdAt: u.createdAt || null,
              joinedDate: u.createdAt ? u.createdAt.slice(0, 10) : "Recently",
              gstNumber: "Pending Submission",
              gstStatus: isApproved ? "Verified Active" : (u.status === "INACTIVE" ? "Deactivated" : "Pending Verification"),
              status: isPending ? "PENDING_APPROVAL" : (u.status === "INACTIVE" ? "INACTIVE" : "ACTIVE"),
              rawStatus: u.status,
            };
          });
        return createApiResponse(liveVendors);
      }
    } catch (err) {
      console.error("Failed to load live vendors:", err);
    }
    return createApiResponse([]);
  },

  async getVendorById(id) {
    try {
      const response = await axiosClient.get(`/api/admin/vendors/${id}`);
      if (response.data?.success && response.data?.data) {
        const d = response.data.data;
        const isPending = d.status === "PENDING" || d.status === "PENDING_APPROVAL";
        const isApproved = d.status === "ACTIVE" || d.status === "APPROVED";
        return createApiResponse({
          id: d.id,
          name: d.businessName || d.companyName || d.name || "Vendor Partner",
          businessName: d.businessName || d.companyName || d.name,
          companyName: d.companyName || d.businessName,
          tradeName: d.tradeName || "",
          contactPerson: d.contactPerson || d.name,
          ownerName: d.name,
          email: d.email,
          phone: d.phone || "—",
          alternatePhone: d.alternatePhone || d.alternateNumber || "—",
          address: d.address || "Hub Operations",
          city: d.address || "Primary Hub",
          gstNumber: d.gstin || "Pending Submission",
          gstStatus: isApproved ? "Verified Active" : "Pending Verification",
          panNumber: d.pan || "—",
          bankName: d.bankName || "—",
          accountNumber: d.accountNumber || "—",
          ifsc: d.ifsc || "—",
          branch: d.branch || "—",
          rating: 5.0,
          joinedDate: d.createdAt ? d.createdAt.slice(0, 10) : "Recently",
          createdAt: d.createdAt,
          status: isPending ? "PENDING_APPROVAL" : (isApproved ? "APPROVED" : d.status),
          rawStatus: d.status,
          gstDocumentUrl: d.gstDocumentUrl,
          panDocumentUrl: d.panDocumentUrl,
          bankProofDocumentUrl: d.bankProofDocumentUrl,
          businessProofDocumentUrl: d.businessProofDocumentUrl,
          idProofDocumentUrl: d.idProofDocumentUrl,
          addressProofDocumentUrl: d.addressProofDocumentUrl,
          vehicles: Array.isArray(d.vehicles) ? d.vehicles : [],
          drivers: Array.isArray(d.drivers) ? d.drivers : [],
        });
      }
    } catch (err) {
      console.warn("Direct backend getVendorById failed, checking list fallback:", err.message);
    }
    const res = await this.getVendors();
    const vendor = (res.data || []).find((v) => String(v.id) === String(id));
    if (!vendor) throw new Error("Vendor not found in database registry");
    const vendorVehicles = initialVehicles.filter((v) => String(v.vendorId) === String(id));
    const vendorDrivers = initialDrivers.filter((d) => String(d.vendorId) === String(id));
    return createApiResponse({ ...vendor, vehicles: vendorVehicles, drivers: vendorDrivers });
  },

  async approveVendor(id) {
    try {
      const updateRes = await this.updateUserStatus(id, "ACTIVE");
      return createApiResponse(
        { id, status: "APPROVED", ...updateRes.data },
        "Vendor approved and activated in live database"
      );
    } catch (err) {
      console.error("Failed to approve vendor in database:", err);
      throw err;
    }
  },

  async updateDriver(driverId, data) {
    try {
      const response = await axiosClient.put(`/api/fleet/drivers/${driverId}`, data);
      if (response.data?.success) {
        return response.data;
      }
    } catch (err) {
      console.warn("Backend updateDriver request failed, returning local state:", err.message);
    }
    return createApiResponse(data, "Driver updated successfully");
  },

  async updateVendor(vendorId, data) {
    try {
      const response = await axiosClient.put(`/api/vendor/profile`, data);
      if (response.data?.success) {
        return response.data;
      }
    } catch (err) {
      console.warn("Backend updateVendor request failed, returning local state:", err.message);
    }
    return createApiResponse(data, "Vendor profile updated successfully");
  },

  async getOperationsUsers() {
    const res = await this.getAllUsers();
    if (res.success && Array.isArray(res.data)) {
      const opsStaff = res.data
        .filter((u) => u.role === "OPERATIONS")
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone || "—",
          role: "Operations Dispatcher",
          status: u.status || "ACTIVE",
          shiftsAssigned: u.businessName || "Standard Shift (08:00 - 17:00)",
          lastLoginAt: u.lastLoginAt || null,
          createdAt: u.createdAt,
        }));
      return createApiResponse(opsStaff);
    }
    return createApiResponse([]);
  },

  async createOperationsUser(data) {
    try {
      const response = await axiosClient.post("/api/admin/users/operations", {
        name: data.name,
        email: data.email,
        phone: data.phone || "+91 98000 00000",
        password: data.password || "Operations@123",
      });

      return createApiResponse(response.data.data, "Operations staff user created successfully");
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      throw new Error(msg);
    }
  },

  async getRefunds() {
    await simulateLatency();
    return createApiResponse(refunds);
  },

  async processRefund(id, approvedRefund, reason) {
    await simulateLatency();
    const ref = refunds.find((r) => r.id === id);
    if (ref) {
      ref.status = "COMPLETED";
      ref.approvedRefund = approvedRefund;
      ref.resolutionNotes = reason;
      ref.processedAt = new Date().toISOString();
    }
    return createApiResponse(ref, "Refund authorized and processed");
  },

  async getModelConfigs() {
    try {
      const res = await axiosClient.get("/api/admin/models");
      return res.data;
    } catch (err) {
      console.warn("Falling back to local models:", err.message);
      const res = await axiosClient.get("/api/vehicles/models");
      return res.data;
    }
  },

  async saveModelConfig(data) {
    const res = await axiosClient.post("/api/admin/models", data);
    return res.data;
  },

  async toggleModelConfigStatus(id) {
    const res = await axiosClient.patch(`/api/admin/models/${id}/toggle-status`);
    return res.data;
  },

  async uploadModelPhoto(file) {
    const formData = new FormData();
    formData.append("file", file);
    const res = await axiosClient.post("/api/admin/models/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  },

  async deleteAllModels() {
    const res = await axiosClient.delete("/api/admin/models/all");
    return res.data;
  },

  async deleteModelConfig(id) {
    const res = await axiosClient.delete(`/api/admin/models/${id}`);
    return res.data;
  },

  async deleteCategory(category) {
    const res = await axiosClient.delete(`/api/admin/models/category/${encodeURIComponent(category)}`);
    return res.data;
  },

  async getCategoryPresets() {
    try {
      const res = await axiosClient.get("/api/vehicles/category-presets");
      return res.data?.data || {};
    } catch (err) {
      console.warn("Failed to fetch category presets from backend:", err.message);
      return {};
    }
  },

  async addCategoryPreset(category, modelName = "", seatingCapacity = "4", fuelType = "Diesel") {
    const params = new URLSearchParams({ category, modelName, seatingCapacity, fuelType });
    const res = await axiosClient.post(`/api/admin/category-presets?${params.toString()}`);
    return res.data;
  },

  async deleteCategoryPreset(category) {
    const res = await axiosClient.delete(`/api/admin/category-presets/category/${encodeURIComponent(category)}`);
    return res.data;
  },

  async deleteModelPreset(category, modelName) {
    const params = new URLSearchParams({ category, modelName });
    const res = await axiosClient.delete(`/api/admin/category-presets/model?${params.toString()}`);
    return res.data;
  },

  async seedDefaultModels() {
    const res = await axiosClient.post("/api/admin/models/seed-defaults");
    return res.data;
  },

  async getTariffs() {
    try {
      const res = await axiosClient.get("/api/admin/tariffs");
      return res.data;
    } catch (err) {
      console.warn("Failed to fetch tariffs from backend:", err.message);
      return { success: true, data: [] };
    }
  },

  async getStandardTariffs() {
    try {
      const res = await axiosClient.get("/api/admin/tariffs/standard");
      return res.data;
    } catch (err) {
      console.warn("Failed to fetch standard tariffs from backend:", err.message);
      return { success: true, data: [] };
    }
  },

  async getSeasonalTariffs() {
    try {
      const res = await axiosClient.get("/api/admin/tariffs/seasonal");
      return res.data;
    } catch (err) {
      console.warn("Failed to fetch seasonal tariffs from backend:", err.message);
      return { success: true, data: [] };
    }
  },

  async saveTariff(data) {
    const res = await axiosClient.post("/api/admin/tariffs", data);
    return res.data;
  },

  async deleteAllTariffs() {
    const res = await axiosClient.delete("/api/admin/tariffs/all");
    return res.data;
  },

  async deleteTariff(id) {
    const res = await axiosClient.delete(`/api/admin/tariffs/${id}`);
    return res.data;
  },

  async toggleTariffStatus(id, active) {
    const res = await axiosClient.patch(`/api/admin/tariffs/${id}/status`, { active });
    return res.data;
  },

  async bulkToggleTariffStatus(payload) {
    const res = await axiosClient.patch("/api/admin/tariffs/bulk-status", payload);
    return res.data;
  },

  // === AIRPORT DISTANCE SLAB TARIFFS ===
  async getAirportTariffs(params = {}) {
    try {
      const res = await axiosClient.get("/api/admin/airport-tariffs", { params });
      return res.data?.data || [];
    } catch (err) {
      console.warn("Failed to fetch airport tariffs from backend:", err.message);
      return [];
    }
  },

  async saveAirportTariff(data) {
    const res = await axiosClient.post("/api/admin/airport-tariffs", data);
    return res.data;
  },

  async deleteAirportTariff(id) {
    const res = await axiosClient.delete(`/api/admin/airport-tariffs/${id}`);
    return res.data;
  },

  async toggleAirportTariffStatus(id, status) {
    const res = await axiosClient.put(`/api/admin/airport-tariffs/${id}/status`, { status });
    return res.data;
  },

  async seedDefaultAirportTariffs() {
    const res = await axiosClient.post("/api/admin/airport-tariffs/seed-defaults");
    return res.data?.data || [];
  },

  // === ONE-WAY ROUTE TARIFFS ===
  async getOneWayRoutes(params = {}) {
    try {
      const res = await axiosClient.get("/api/admin/one-way-routes", { params });
      return res.data?.data || [];
    } catch (err) {
      console.warn("Failed to fetch one-way route tariffs:", err.message);
      return [];
    }
  },

  async saveOneWayRoute(data) {
    const res = await axiosClient.post("/api/admin/one-way-routes", data);
    return res.data;
  },

  async deleteOneWayRoute(id) {
    const res = await axiosClient.delete(`/api/admin/one-way-routes/${id}`);
    return res.data;
  },

  async toggleOneWayRouteStatus(id, status) {
    const res = await axiosClient.put(`/api/admin/one-way-routes/${id}/status`, { status });
    return res.data;
  },

  async calculateRate(params) {
    const res = await axiosClient.get("/api/vehicles/rate-calculator", { params });
    return res.data;
  },

  async getPricing() {
    return this.getTariffs();
  },

  async updatePricing(category, updatedData) {
    return this.saveTariff(updatedData);
  },

  async getLocations() {
    await simulateLatency();
    return createApiResponse(platformLocations);
  },

  async getServices() {
    await simulateLatency();
    return createApiResponse(platformServices);
  },

  async getReviews() {
    await simulateLatency();
    return createApiResponse(initialReviews);
  },

  async getComplaints() {
    await simulateLatency();
    return createApiResponse(complaints);
  },

  async updateComplaint(id, newStatus) {
    await simulateLatency();
    const c = complaints.find((item) => item.id === id);
    if (c) c.status = newStatus;
    return createApiResponse(c, "Complaint ticket updated");
  },

  async getAuditLogs(category) {
    try {
      const response = await axiosClient.get("/api/admin/audit-logs", {
        params: category ? { category } : {},
      });
      return {
        success: true,
        source: "backend",
        data: response.data?.data || [],
      };
    } catch (err) {
      console.error("Backend error for getAuditLogs:", err);
      return {
        success: false,
        error: err.response?.data?.message || err.message,
        data: [],
      };
    }
  },

  async getAuditLogsPaginated({
    category,
    status,
    event,
    search,
    page = 1,
    size = 10,
    sortBy = "createdAt",
    sortDir = "desc",
  } = {}) {
    try {
      const params = {
        page,
        size,
        sortBy,
        sortDir,
      };
      if (category && category !== "ALL") params.category = category;
      if (status && status !== "ALL") params.status = status;
      if (event && event !== "ALL") params.event = event;
      if (search && search.trim()) params.search = search.trim();

      const response = await axiosClient.get("/api/admin/audit-logs", { params });
      const pagedData = response.data?.data;
      return {
        success: true,
        source: "backend",
        data: pagedData?.content || [],
        pagination: {
          page: pagedData?.page ?? page,
          size: pagedData?.size ?? size,
          totalElements: pagedData?.totalElements ?? 0,
          totalPages: pagedData?.totalPages ?? 1,
          first: pagedData?.first ?? true,
          last: pagedData?.last ?? true,
          empty: pagedData?.empty ?? false,
        },
      };
    } catch (err) {
      console.error("Backend error for getAuditLogsPaginated:", err);
      return {
        success: false,
        error: err.response?.data?.message || err.message,
        data: [],
        pagination: {
          page,
          size,
          totalElements: 0,
          totalPages: 1,
          first: true,
          last: true,
          empty: true,
        },
      };
    }
  },

  async getSecurityAuditLogs() {
    try {
      const response = await axiosClient.get("/api/admin/audit-logs", {
        params: { category: "SECURITY" },
      });
      return {
        success: true,
        source: "backend",
        data: response.data?.data || [],
      };
    } catch (err) {
      console.error("Backend error for getSecurityAuditLogs:", err);
      return {
        success: false,
        error: err.response?.data?.message || err.message,
        data: [],
      };
    }
  },

  async getActivityLogs() {
    try {
      const response = await axiosClient.get("/api/admin/audit-logs");
      const allLogs = response.data?.data || [];
      // Platform activity logs encompass all non-security operational events (BOOKING, FLEET, OPERATIONS, VENDOR, DISPATCH)
      const activityLogs = allLogs.filter(
        (l) => l.category && l.category.toUpperCase() !== "SECURITY"
      );
      return {
        success: true,
        source: "backend",
        data: activityLogs,
      };
    } catch (err) {
      console.error("Backend error for getActivityLogs:", err);
      return {
        success: false,
        error: err.response?.data?.message || err.message,
        data: [],
      };
    }
  },

  async logSecurityEvent(entry) {
    try {
      const payload = {
        category: "SECURITY",
        event: entry.event || "SECURITY_ACTION",
        userId: entry.userId,
        userName: entry.userName,
        userRole: entry.userRole,
        ipAddress: entry.ipAddress || (typeof window !== "undefined" ? window.location.hostname : "127.0.0.1"),
        device: entry.device || (typeof navigator !== "undefined" ? navigator.userAgent : "Browser Client"),
        status: entry.status || "SUCCESS",
        details: entry.details,
      };
      const response = await axiosClient.post("/api/admin/audit-logs", payload);
      return response.data?.data;
    } catch (err) {
      console.error("Failed to record security event in backend:", err);
      return null;
    }
  },

  async logActivityEvent(entry) {
    try {
      const payload = {
        category: "ACTIVITY",
        event: entry.actionCode || entry.event || "PLATFORM_ACTION",
        userId: entry.operatorId || entry.userId,
        userName: entry.operatorName || entry.userName,
        userRole: entry.operatorRole || entry.userRole,
        module: entry.module,
        targetEntity: entry.targetEntity,
        ipAddress: entry.ipAddress || (typeof window !== "undefined" ? window.location.hostname : "127.0.0.1"),
        device: entry.device || (typeof navigator !== "undefined" ? navigator.userAgent : "Browser Client"),
        status: entry.status || "SUCCESS",
        details: entry.details,
      };
      const response = await axiosClient.post("/api/admin/audit-logs", payload);
      return response.data?.data;
    } catch (err) {
      console.error("Failed to record activity event in backend:", err);
      return null;
    }
  },

  // === DYNAMIC PROMO & COUPON SYSTEM ===
  async getAllCoupons() {
    try {
      const response = await axiosClient.get("/api/admin/coupons");
      return response.data;
    } catch (err) {
      console.error("Failed to fetch coupons:", err);
      throw err;
    }
  },

  async createCoupon(data) {
    const response = await axiosClient.post("/api/admin/coupons", data);
    return response.data;
  },

  async updateCoupon(id, data) {
    const response = await axiosClient.put(`/api/admin/coupons/${id}`, data);
    return response.data;
  },

  async deleteCoupon(id) {
    const response = await axiosClient.delete(`/api/admin/coupons/${id}`);
    return response.data;
  },

  async toggleCouponStatus(id) {
    const response = await axiosClient.patch(`/api/admin/coupons/${id}/toggle`);
    return response.data;
  },

  // === PROMO POPUP BANNER ===
  async getPromoPopup() {
    const response = await axiosClient.get("/api/admin/promo-popup");
    return response.data;
  },

  async uploadPromoPopupImage(file) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await axiosClient.post("/api/admin/promo-popup/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  async updatePromoPopup(data) {
    const response = await axiosClient.put("/api/admin/promo-popup", data);
    return response.data;
  },

  async togglePromoPopupStatus() {
    const response = await axiosClient.patch("/api/admin/promo-popup/toggle");
    return response.data;
  },

  async resetPromoPopup() {
    const response = await axiosClient.post("/api/admin/promo-popup/reset");
    return response.data;
  },

  // === BANNERS & PROMOTIONS MANAGEMENT ===
  async getBanners() {
    const response = await axiosClient.get("/api/admin/banners");
    return response.data;
  },

  async getBannerById(id) {
    const response = await axiosClient.get(`/api/admin/banners/${id}`);
    return response.data;
  },

  async createBanner(data) {
    const response = await axiosClient.post("/api/admin/banners", data);
    return response.data;
  },

  async updateBanner(id, data) {
    const response = await axiosClient.put(`/api/admin/banners/${id}`, data);
    return response.data;
  },

  async toggleBannerStatus(id) {
    const response = await axiosClient.patch(`/api/admin/banners/${id}/toggle`);
    return response.data;
  },

  async deleteBanner(id) {
    const response = await axiosClient.delete(`/api/admin/banners/${id}`);
    return response.data;
  },

  async uploadBannerMedia(file) {
    const formData = new FormData();
    formData.append("file", file);
    const response = await axiosClient.post("/api/admin/banners/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  // === HERO SECTIONS CMS (MULTI-IMAGE & COPY) ===
  async getHeroSections() {
    const response = await axiosClient.get("/api/admin/banners/hero");
    return response.data;
  },

  async getHeroSectionByPageKey(pageKey) {
    const response = await axiosClient.get(`/api/admin/banners/hero/${pageKey}`);
    return response.data;
  },

  async updateHeroSection(pageKey, data) {
    const response = await axiosClient.put(`/api/admin/banners/hero/${pageKey}`, data);
    return response.data;
  },

  async clearHeroSection(pageKey) {
    const response = await axiosClient.post(`/api/admin/banners/hero/${pageKey}/clear`);
    return response.data;
  },

  // === UPI PAYMENT CONFIGURATION ===
  async getUpiConfig() {
    const response = await axiosClient.get("/api/admin/upi/config");
    return response.data;
  },

  async updateUpiConfig(data) {
    const response = await axiosClient.put("/api/admin/upi/config", data);
    return response.data;
  },

  // === PAYMENT PROOF VERIFICATION ===
  async verifyBookingPayment(bookingIdOrRef, { action, rejectionReason }) {
    const response = await axiosClient.post(`/api/operations/bookings/${bookingIdOrRef}/verify-payment`, {
      action,
      rejectionReason,
    });
    return response.data;
  },

  // === DRIVER ALLOWANCE RULES ===
  async getDriverAllowances() {
    const response = await axiosClient.get("/api/admin/driver-allowances");
    return response.data;
  },

  async createDriverAllowance(data) {
    const response = await axiosClient.post("/api/admin/driver-allowances", data);
    return response.data;
  },

  async updateDriverAllowance(id, data) {
    const response = await axiosClient.put(`/api/admin/driver-allowances/${id}`, data);
    return response.data;
  },

  async deleteDriverAllowance(id) {
    const response = await axiosClient.delete(`/api/admin/driver-allowances/${id}`);
    return response.data;
  },

  async toggleDriverAllowanceStatus(id) {
    const response = await axiosClient.patch(`/api/admin/driver-allowances/${id}/toggle`);
    return response.data;
  },

  // === CUSTOMER ENQUIRIES / LEADS ===
  async getEnquiries(status) {
    const response = await axiosClient.get("/api/admin/enquiries", {
      params: status && status !== "ALL" ? { status } : {},
    });
    return response.data;
  },

  async getEnquiryStats() {
    const response = await axiosClient.get("/api/admin/enquiries/stats");
    return response.data;
  },

  async updateEnquiryStatus(id, { status, adminNotes }) {
    const response = await axiosClient.put(`/api/admin/enquiries/${id}/status`, {
      status,
      adminNotes,
    });
    return response.data;
  },

  async deleteEnquiry(id) {
    const response = await axiosClient.delete(`/api/admin/enquiries/${id}`);
    return response.data;
  },

  // === SEARCH HISTORY TRACKING ===
  async getSearchHistory({ serviceType, search, startDate, endDate, page = 0, size = 20 } = {}) {
    const params = { page, size };
    if (serviceType && serviceType !== "ALL") params.serviceType = serviceType;
    if (search && search.trim()) params.search = search.trim();
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    const response = await axiosClient.get("/api/admin/search-history", { params });
    return response.data;
  },

  async getSearchHistoryStats() {
    const response = await axiosClient.get("/api/admin/search-history/stats");
    return response.data;
  },

  async getSearchHistoryById(id) {
    const response = await axiosClient.get(`/api/admin/search-history/${id}`);
    return response.data;
  },

  async deleteSearchHistory(id) {
    const response = await axiosClient.delete(`/api/admin/search-history/${id}`);
    return response.data;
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
    const params = customPhone ? { customPhone } : {};
    const res = await axiosClient.post(`/api/operations/bookings/${bookingIdOrRef}/send-whatsapp-invoice`, null, { params });
    return createApiResponse(res.data?.data || "Official tax invoice dispatched successfully via WhatsApp");
  },

  async sendWhatsAppBookingBill(bookingIdOrRef, customPhone) {
    const params = customPhone ? { customPhone } : {};
    const res = await axiosClient.post(`/api/operations/bookings/${bookingIdOrRef}/send-booking-bill`, null, { params });
    return createApiResponse(res.data?.data || "Booking confirmation bill dispatched successfully via WhatsApp");
  },
};
