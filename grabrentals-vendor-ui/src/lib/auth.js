"use client";

import axios from "axios";

export const VENDOR_SESSION_KEY = "grabrentals_vendor_session";
export const VENDOR_TOKEN_KEY = "grabrentals_vendor_token";

export const DRIVER_SESSION_KEY = "grabrentals_driver_session";
export const DRIVER_TOKEN_KEY = "grabrentals_driver_token";

const SESSION_KEY = VENDOR_SESSION_KEY;
const TOKEN_KEY = VENDOR_TOKEN_KEY;

const ONBOARDING_KEY = "grabrentals_vendor_onboarding";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export function isDriverContext() {
  if (typeof window === "undefined") return false;
  return window.location.pathname.startsWith("/driver");
}

function isJwtExpired(token) {
  if (!token || typeof token !== "string") return true;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.exp === "number") {
      return payload.exp * 1000 <= Date.now();
    }
    return false;
  } catch {
    return false;
  }
}

export function getVendorAuthToken() {
  if (typeof window === "undefined") return null;
  try {
    let token = localStorage.getItem(VENDOR_TOKEN_KEY);
    if (!token) {
      const raw = localStorage.getItem(VENDOR_SESSION_KEY);
      if (raw) {
        const session = JSON.parse(raw);
        if (session?.token) token = session.token;
      }
    }
    if (!token) return null;
    if (isJwtExpired(token)) {
      logout("vendor");
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export function getDriverAuthToken() {
  if (typeof window === "undefined") return null;
  try {
    let token = localStorage.getItem(DRIVER_TOKEN_KEY);
    if (!token) {
      const raw = localStorage.getItem(DRIVER_SESSION_KEY);
      if (raw) {
        const session = JSON.parse(raw);
        if (session?.token) token = session.token;
      }
    }
    if (!token) return null;
    if (isJwtExpired(token)) {
      logout("driver");
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export function getAuthToken() {
  if (isDriverContext()) {
    return getDriverAuthToken();
  }
  return getVendorAuthToken();
}

export function getVendorUser() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(VENDOR_SESSION_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw);
    const token = getVendorAuthToken();
    if (!token || !user) return null;
    if (user?.role === "DRIVER") {
      logout("vendor");
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

export function getDriverUser() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DRIVER_SESSION_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw);
    const token = getDriverAuthToken();
    if (!token || !user) return null;
    if (user?.role && user.role !== "DRIVER") {
      logout("driver");
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

export function getCurrentUser() {
  if (isDriverContext()) {
    return getDriverUser();
  }
  return getVendorUser();
}

export function isVendorAuthenticated() {
  if (typeof window === "undefined") return false;
  return Boolean(getVendorAuthToken() && getVendorUser());
}

export function isDriverAuthenticated() {
  if (typeof window === "undefined") return false;
  return Boolean(getDriverAuthToken() && getDriverUser());
}

export function isAuthenticated() {
  if (typeof window === "undefined") return false;
  return isDriverContext() ? isDriverAuthenticated() : isVendorAuthenticated();
}

export function getVendorStatus() {
  const user = getVendorUser();
  return user?.status || "PENDING";
}

export function isVendorApproved() {
  const status = getVendorStatus();
  return status === "ACTIVE";
}

export function updateSessionStatus(newStatus) {
  if (typeof window === "undefined" || !newStatus) return;
  try {
    const raw = localStorage.getItem(VENDOR_SESSION_KEY);
    if (raw) {
      const session = JSON.parse(raw);
      session.status = newStatus;
      localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(session));
    }
  } catch (ignored) {}
}

export function logout(target) {
  if (typeof window === "undefined") return;
  const isDriver = target === "driver" || (target !== "vendor" && isDriverContext());
  if (isDriver) {
    localStorage.removeItem(DRIVER_SESSION_KEY);
    localStorage.removeItem(DRIVER_TOKEN_KEY);
  } else {
    localStorage.removeItem(VENDOR_SESSION_KEY);
    localStorage.removeItem(VENDOR_TOKEN_KEY);
    localStorage.removeItem("grab_portal_role");
    localStorage.removeItem("grab_portal_email");
  }
}

export function getOnboardingData() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveOnboardingData(updates) {
  if (typeof window === "undefined") return;
  try {
    const existing = getOnboardingData() || {};
    const updated = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error("Failed to save onboarding progress:", err);
  }
}

export function clearOnboardingData() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(ONBOARDING_KEY);
  }
}

export async function sendOtp(phone, options = {}) {
  const cleanPhone = String(phone || "").trim();
  if (!cleanPhone || cleanPhone.replace(/[^0-9]/g, "").length < 10) {
    return { success: false, error: "Please enter a valid 10-digit phone number." };
  }

  const payload = { phone: cleanPhone };
  if (options.purpose) {
    payload.purpose = options.purpose;
  }
  if (options.role) {
    payload.role = options.role;
  }

  try {
    const res = await axios.post(
      `${API_BASE_URL}/api/auth/otp/send`,
      payload,
      { headers: { "Content-Type": "application/json" }, timeout: 15000 }
    );

    if (res.data?.success) {
      return {
        success: true,
        message: res.data.message || "Verification code sent to your phone.",
        devOtp: res.data.data?.devOtp,
        expiresInSeconds: res.data.data?.expiresInSeconds || 300,
        userExists: res.data.data?.userExists,
        existingRole: res.data.data?.existingRole,
      };
    }

    return {
      success: false,
      error: res.data?.message || "Failed to send verification code. Please try again.",
    };
  } catch (err) {
    const msg = err.response?.data?.message || "Unable to send verification code. Please try again.";
    const isExistingUser =
      msg.toLowerCase().includes("already registered") ||
      msg.toLowerCase().includes("already exists") ||
      (err.response?.status === 400 && msg.toLowerCase().includes("log in"));

    return {
      success: false,
      error: msg,
      userExists: isExistingUser,
    };
  }
}

export async function verifyVendorOtp({ phone, otp, name, businessName, purpose = "LOGIN" }) {
  const cleanPhone = String(phone || "").trim();
  const cleanOtp = String(otp || "").trim();

  if (!cleanPhone || !cleanOtp) {
    return { success: false, error: "Please provide both phone number and verification code." };
  }

  try {
    const res = await axios.post(
      `${API_BASE_URL}/api/auth/otp/verify`,
      {
        phone: cleanPhone,
        otp: cleanOtp,
        role: "FLEET",
        purpose: purpose,
        name: name ? String(name).trim() : undefined,
        businessName: businessName ? String(businessName).trim() : undefined,
      },
      { headers: { "Content-Type": "application/json" }, timeout: 15000 }
    );

    if (res.data?.success && res.data?.data?.accessToken) {
      const token = res.data.data.accessToken;
      const beUser = res.data.data.user;
      const role = beUser.role || "FLEET";
      const isNewUser = res.data.data.isNewUser ?? true;

      const status = beUser?.status || "PENDING";

      const userObj = {
        id: beUser.id,
        email: beUser.email,
        phone: cleanPhone,
        name: beUser.name || name || "Vendor Partner",
        businessName: beUser.businessName || businessName || "Fleet Partner",
        role: role,
        status: status,
        token: token,
        loginTime: new Date().toISOString(),
      };

      if (typeof window !== "undefined") {
        if (role === "DRIVER") {
          localStorage.setItem(DRIVER_SESSION_KEY, JSON.stringify(userObj));
          localStorage.setItem(DRIVER_TOKEN_KEY, token);
        } else {
          localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(userObj));
          localStorage.setItem(VENDOR_TOKEN_KEY, token);
          localStorage.setItem("grab_portal_role", role.toLowerCase());
          localStorage.setItem("grab_portal_email", beUser.email);
        }
      }

      return {
        success: true,
        user: userObj,
        isNewUser: isNewUser,
        redirectUrl: role === "DRIVER" ? "/driver/dashboard" : "/vendor/dashboard",
        message: "Phone verified successfully.",
      };
    }

    return {
      success: false,
      error: res.data?.message || "Invalid or expired verification code.",
    };
  } catch (err) {
    const msg = err.response?.data?.message || "Verification failed. Please check the code and try again.";
    return { success: false, error: msg };
  }
}

export async function verifyDriverOtp({ phone, otp, purpose = "LOGIN" }) {
  const cleanPhone = String(phone || "").trim();
  const cleanOtp = String(otp || "").trim();

  if (!cleanPhone || !cleanOtp) {
    return { success: false, error: "Please provide both mobile number and verification code." };
  }

  try {
    const res = await axios.post(
      `${API_BASE_URL}/api/auth/otp/verify`,
      {
        phone: cleanPhone,
        otp: cleanOtp,
        role: "DRIVER",
        purpose: purpose,
      },
      { headers: { "Content-Type": "application/json" }, timeout: 15000 }
    );

    if (res.data?.success && res.data?.data?.accessToken) {
      const token = res.data.data.accessToken;
      const beUser = res.data.data.user;
      const role = beUser.role || "DRIVER";

      const userObj = {
        id: beUser.id,
        email: beUser.email,
        phone: cleanPhone,
        name: beUser.name || "Chauffeur",
        role: role,
        status: beUser.status || "ACTIVE",
        token: token,
        loginTime: new Date().toISOString(),
      };

      if (typeof window !== "undefined") {
        localStorage.setItem(DRIVER_SESSION_KEY, JSON.stringify(userObj));
        localStorage.setItem(DRIVER_TOKEN_KEY, token);
      }

      return {
        success: true,
        user: userObj,
        redirectUrl: "/driver/dashboard",
        message: "Chauffeur verified successfully.",
      };
    }

    return {
      success: false,
      error: res.data?.message || "Invalid or expired verification code.",
    };
  } catch (err) {
    const msg = err.response?.data?.message || "Verification failed. Please check the code and try again.";
    return { success: false, error: msg };
  }
}

export async function login(identifier, password) {
  const cleanId = String(identifier || "").trim();
  const cleanPass = String(password || "").trim();

  if (!cleanId || !cleanPass) {
    return { success: false, error: "Please enter your mobile number or email and password." };
  }

  try {
    const res = await axios.post(
      `${API_BASE_URL}/api/auth/login`,
      { email: cleanId, password: cleanPass },
      { headers: { "Content-Type": "application/json" }, timeout: 15000 }
    );

    if (res.data?.success && res.data?.data?.accessToken) {
      const token = res.data.data.accessToken;
      const beUser = res.data.data.user;
      const role = beUser.role || "FLEET";
      const status = beUser?.status || "PENDING";

      const userObj = {
        id: beUser.id,
        email: beUser.email,
        phone: beUser.phone,
        name: beUser.name || "Vendor Partner",
        businessName: beUser.businessName || "Vendor Operations",
        role: role,
        status: status,
        token: token,
        loginTime: new Date().toISOString(),
      };

      if (typeof window !== "undefined") {
        if (role === "DRIVER") {
          localStorage.setItem(DRIVER_SESSION_KEY, JSON.stringify(userObj));
          localStorage.setItem(DRIVER_TOKEN_KEY, token);
        } else {
          localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(userObj));
          localStorage.setItem(VENDOR_TOKEN_KEY, token);
          localStorage.setItem("grab_portal_role", role.toLowerCase());
          localStorage.setItem("grab_portal_email", beUser.email || beUser.phone || cleanId);
        }
      }

      return {
        success: true,
        user: userObj,
        redirectUrl: role === "DRIVER" ? "/driver/dashboard" : "/vendor/dashboard",
      };
    }

    return {
      success: false,
      error: res.data?.message || "Login failed. Please check your credentials.",
    };
  } catch (err) {
    if (err.response?.data?.message) {
      return {
        success: false,
        error: err.response.data.message,
      };
    }

    return {
      success: false,
      error: "Unable to sign in. Please verify your connection and try again.",
    };
  }
}

export async function registerVendor({ name, email, phone, password, businessName }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPass = String(password || "").trim();
  const cleanName = String(name || "").trim();
  const cleanPhone = String(phone || "").trim();
  const cleanBiz = String(businessName || "").trim();

  if (!cleanName || !cleanEmail || !cleanPhone || !cleanPass || !cleanBiz) {
    return { success: false, error: "Please fill in all required fields." };
  }

  try {
    const res = await axios.post(
      `${API_BASE_URL}/api/auth/register/vendor`,
      {
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        password: cleanPass,
        businessName: cleanBiz,
      },
      { headers: { "Content-Type": "application/json" }, timeout: 15000 }
    );

    if (res.data?.success) {
      return {
        success: true,
        data: res.data.data,
        message: res.data.message || "Vendor registered successfully.",
      };
    }

    return {
      success: false,
      error: res.data?.message || "Registration failed. Please try again.",
      fieldErrors: res.data?.data || null,
    };
  } catch (err) {
    if (err.response?.data) {
      const respData = err.response.data;
      return {
        success: false,
        error: respData.message || "Registration failed. Please verify your details.",
        fieldErrors: typeof respData.data === "object" ? respData.data : null,
      };
    }

    return {
      success: false,
      error: "Unable to register. Please check your connection and try again.",
    };
  }
}
