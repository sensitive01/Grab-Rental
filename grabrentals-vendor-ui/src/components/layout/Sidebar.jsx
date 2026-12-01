"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, 
  Car, 
  Users, 
  CalendarCheck, 
  Navigation, 
  TrendingUp, 
  CreditCard, 
  FileText, 
  LogOut, 
  ChevronDown, 
  ChevronRight,
  ShieldCheck,
  X,
  Clock,
  CheckCircle2,
  AlertCircle,
  KeyRound
} from "lucide-react";
import { getCurrentUser, getAuthToken, logout } from "@/lib/auth";
import { vendorApi } from "@/lib/vendorApi";
import { useLanguage } from "@/context/LanguageContext";

export default function Sidebar({ isOpen, onClose }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [currentUser, setCurrentUser] = useState(() => (typeof window !== "undefined" ? getCurrentUser() : null));
  const [requestsCount, setRequestsCount] = useState(0);
  const [expiringDocsCount, setExpiringDocsCount] = useState(0);
  const [activeTripsCount, setActiveTripsCount] = useState(0);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    const user = getCurrentUser();
    if (user?.role === "DRIVER") return;

    async function loadCounts() {
      try {
        const [reqs, docs, bookings, prof] = await Promise.all([
          vendorApi.getBookingRequests().catch(() => []),
          vendorApi.getDocuments().catch(() => []),
          vendorApi.getBookings().catch(() => []),
          vendorApi.getProfile().catch(() => null)
        ]);

        if (prof) {
          setCurrentUser((prev) => ({
            ...prev,
            businessName: prof.businessName || prev?.businessName,
            name: prof.ownerName || prev?.name,
            vendorId: prof.vendorId || prof.vendorIdCode || prev?.vendorId
          }));
        }

        setRequestsCount(Array.isArray(reqs) ? reqs.length : 0);

        const expiring = Array.isArray(docs)
          ? docs.filter((d) => (d.status || "").toLowerCase().includes("expiring")).length
          : 0;
        setExpiringDocsCount(expiring);

        const active = Array.isArray(bookings)
          ? bookings.filter((b) => (b.status || "").toLowerCase().includes("active") || (b.status || "").toLowerCase().includes("transit")).length
          : 0;
        setActiveTripsCount(active);
      } catch (err) {
        console.warn("Could not load sidebar counts:", err);
      }
    }

    loadCounts();
  }, [pathname]);

  const displayName = currentUser?.name || "Vendor Partner";
  const displayCompany = currentUser?.businessName && currentUser.businessName !== "Fleet Partner"
    ? currentUser.businessName
    : (currentUser?.name ? `${currentUser.name} · Fleet` : "Independent Fleet Partner");
  const displayInitials = displayName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  
  // Expandable submenus state
  const [vehiclesOpen, setVehiclesOpen] = useState(
    pathname.startsWith("/vendor/vehicles")
  );
  const [driversOpen, setDriversOpen] = useState(
    pathname.startsWith("/vendor/drivers")
  );
  const [bookingsOpen, setBookingsOpen] = useState(
    pathname.startsWith("/vendor/bookings")
  );
  const [tripsOpen, setTripsOpen] = useState(
    pathname.startsWith("/vendor/trips")
  );

  const isActive = (href) => {
    if (href === "/vendor/dashboard") {
      return pathname === "/vendor/dashboard";
    }
    return pathname.startsWith(href);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside
        translate="no"
        className={`notranslate fixed top-0 bottom-0 left-0 z-50 w-72 bg-slate-950 text-slate-300 border-r border-slate-800 flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 no-scrollbar ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-3.5 sm:px-4 flex items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950 shrink-0">
          <Link href="/vendor/dashboard" className="flex items-center gap-2.5 min-w-0 flex-1">
            <img
              src="/images/brand-logo.png"
              alt="Grab Rentals"
              className="h-8.5 w-auto max-w-[44px] object-contain shrink-0 drop-shadow-sm"
            />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-nowrap">
                <span className="font-black text-xs tracking-tight text-white whitespace-nowrap">
                  GRAB RENTALS
                </span>
                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 leading-none shrink-0">
                  VENDOR
                </span>
              </div>
              <span className="text-[10px] text-slate-400 font-medium truncate max-w-[140px]">
                {displayCompany}
              </span>
            </div>
          </Link>

          {/* Close button on mobile */}
          <button
            onClick={onClose}
            className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0 -mr-1"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Navigation */}
        <nav className="flex-1 overflow-y-auto no-scrollbar px-3.5 py-4 space-y-1.5 text-sm font-semibold">
          
          {/* Main: Dashboard */}
          <Link
            href="/vendor/dashboard"
            onClick={() => onClose && onClose()}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
              isActive("/vendor/dashboard")
                ? "bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20"
                : "text-slate-300 hover:bg-slate-900 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <LayoutDashboard className={`w-4 h-4 shrink-0 ${isActive("/vendor/dashboard") ? "text-slate-950" : "text-amber-400"}`} />
              <span className="whitespace-nowrap">{t("dashboard")}</span>
            </div>
          </Link>

          {/* Section: Fleet Assets */}
          <div className="pt-4 pb-1.5 px-3.5 text-xs font-black uppercase tracking-wider text-slate-500">
            {t("fleet_management")}
          </div>

          {/* Vehicles Submenu */}
          <div>
            <button
              type="button"
              onClick={() => setVehiclesOpen(!vehiclesOpen)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                pathname.startsWith("/vendor/vehicles")
                  ? "bg-slate-900 text-white"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Car className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="whitespace-nowrap notranslate" translate="no">{t("fleet_vehicles")}</span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  vehiclesOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {vehiclesOpen && (
              <div className="pl-10 pr-2 py-1 space-y-1 text-xs">
                <Link
                  href="/vendor/vehicles"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/vehicles"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("all_vehicles")}
                </Link>
                <Link
                  href="/vendor/vehicles/add"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/vehicles/add"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("add_vehicle")}
                </Link>
                <Link
                  href="/vendor/vehicles/availability"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/vehicles/availability"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("availability_calendar")}
                </Link>
              </div>
            )}
          </div>

          {/* Drivers Submenu */}
          <div>
            <button
              type="button"
              onClick={() => setDriversOpen(!driversOpen)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                pathname.startsWith("/vendor/drivers")
                  ? "bg-slate-900 text-white"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="whitespace-nowrap notranslate" translate="no">{t("chauffeur_roster")}</span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  driversOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {driversOpen && (
              <div className="pl-10 pr-2 py-1 space-y-1 text-xs">
                <Link
                  href="/vendor/drivers"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/drivers"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("all_drivers")}
                </Link>
                <Link
                  href="/vendor/drivers/add"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/drivers/add"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("add_driver")}
                </Link>
              </div>
            )}
          </div>

          {/* Section: Bookings & Operations */}
          <div className="pt-4 pb-1.5 px-3.5 text-xs font-black uppercase tracking-wider text-slate-500 notranslate" translate="no">
            {t("bookings_dispatch")}
          </div>

          {/* Bookings Submenu */}
          <div>
            <button
              type="button"
              onClick={() => setBookingsOpen(!bookingsOpen)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                pathname.startsWith("/vendor/bookings")
                  ? "bg-slate-900 text-white"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CalendarCheck className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="whitespace-nowrap notranslate" translate="no">{t("assigned_bookings")}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {requestsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-black text-[10px]">
                    {requestsCount}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    bookingsOpen ? "rotate-180" : ""
                  }`}
                />
              </div>
            </button>

            {bookingsOpen && (
              <div className="pl-10 pr-2 py-1 space-y-1 text-xs">
                <Link
                  href="/vendor/bookings"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/bookings"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("all_bookings")}
                </Link>
                <Link
                  href="/vendor/bookings/requests"
                  onClick={() => onClose && onClose()}
                  className={`flex items-center justify-between py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/bookings/requests"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  <span>{t("new_requests")}</span>
                  {requestsCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-black text-[9px]">
                      {requestsCount} New
                    </span>
                  )}
                </Link>
                <Link
                  href="/vendor/bookings/assigned"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/bookings/assigned"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("assigned_trips")}
                </Link>
                <Link
                  href="/vendor/bookings/cancelled"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/bookings/cancelled"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("cancelled_trips")}
                </Link>
              </div>
            )}
          </div>

          {/* Trips Tracking Submenu */}
          <div>
            <button
              type="button"
              onClick={() => setTripsOpen(!tripsOpen)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                pathname.startsWith("/vendor/trips")
                  ? "bg-slate-900 text-white"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Navigation className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="whitespace-nowrap notranslate" translate="no">{t("active_trips")}</span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  tripsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {tripsOpen && (
              <div className="pl-10 pr-2 py-1 space-y-1 text-xs">
                <Link
                  href="/vendor/trips"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/trips"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("trips_hub")}
                </Link>
                <Link
                  href="/vendor/trips/active"
                  onClick={() => onClose && onClose()}
                  className={`flex items-center justify-between py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/trips/active"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  <span>{t("active_live_trips")}</span>
                  {activeTripsCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  )}
                </Link>
                <Link
                  href="/vendor/trips/completed"
                  onClick={() => onClose && onClose()}
                  className={`block py-1.5 px-2 rounded-lg transition-colors notranslate ${
                    pathname === "/vendor/trips/completed"
                      ? "text-amber-400 font-bold bg-amber-400/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                  translate="no"
                >
                  {t("completed_trips")}
                </Link>
              </div>
            )}
          </div>

          {/* Section: Finance & Documents */}
          <div className="pt-4 pb-1.5 px-3.5 text-xs font-black uppercase tracking-wider text-slate-500">
            {t("finance_compliance")}
          </div>

          <Link
            href="/vendor/earnings"
            onClick={() => onClose && onClose()}
            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all ${
              pathname === "/vendor/earnings"
                ? "bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20"
                : "text-slate-300 hover:bg-slate-900 hover:text-white"
            }`}
          >
            <TrendingUp className={`w-4 h-4 shrink-0 ${pathname === "/vendor/earnings" ? "text-slate-950" : "text-amber-400"}`} />
            <span className="whitespace-nowrap">{t("settlements")}</span>
          </Link>

          <Link
            href="/vendor/payments"
            onClick={() => onClose && onClose()}
            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all ${
              pathname === "/vendor/payments"
                ? "bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20"
                : "text-slate-300 hover:bg-slate-900 hover:text-white"
            }`}
          >
            <CreditCard className={`w-4 h-4 shrink-0 ${pathname === "/vendor/payments" ? "text-slate-950" : "text-amber-400"}`} />
            <span className="whitespace-nowrap">{t("payouts_invoices")}</span>
          </Link>

          <Link
            href="/vendor/documents"
            onClick={() => onClose && onClose()}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
              pathname === "/vendor/documents"
                ? "bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20"
                : "text-slate-300 hover:bg-slate-900 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <FileText className={`w-4 h-4 shrink-0 ${pathname === "/vendor/documents" ? "text-slate-950" : "text-amber-400"}`} />
              <span className="whitespace-nowrap">{t("compliance_docs")}</span>
            </div>
            {expiringDocsCount > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full font-black text-[10px] min-w-[18px] text-center ${
                  pathname === "/vendor/documents"
                    ? "bg-slate-950 text-amber-400"
                    : "bg-amber-500 text-slate-950"
                }`}
              >
                {expiringDocsCount}
              </span>
            )}
          </Link>

          {/* Section: Account & Security */}
          <div className="pt-4 pb-1.5 px-3.5 text-xs font-black uppercase tracking-wider text-slate-500">
            {t("account_security")}
          </div>

          <Link
            href="/vendor/reset-password"
            onClick={() => onClose && onClose()}
            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all ${
              pathname === "/vendor/reset-password" || pathname === "/vendor/change-password"
                ? "bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20"
                : "text-slate-300 hover:bg-slate-900 hover:text-white"
            }`}
          >
            <KeyRound className={`w-4 h-4 shrink-0 ${pathname === "/vendor/reset-password" || pathname === "/vendor/change-password" ? "text-slate-950" : "text-amber-400"}`} />
            <span className="whitespace-nowrap">{t("reset_password")}</span>
          </Link>

        </nav>

        {/* Footer User Card */}
        <div className="p-3.5 border-t border-slate-800 bg-slate-950/80">
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-black text-sm shrink-0">
                {displayInitials}
              </div>
              <div className="truncate">
                <p className="text-sm font-bold text-white truncate">{displayName}</p>
                <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
                  <span className="truncate">{displayCompany}</span>
                  {currentUser?.vendorId && (
                    <span className="font-mono text-[9px] bg-slate-800 text-amber-400 px-1 py-0.2 rounded-sm font-bold shrink-0">
                      {currentUser.vendorId}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <Link
              href="/login"
              onClick={() => {
                logout();
                onClose && onClose();
              }}
              title="Log Out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <LogOut className="w-4 h-4 text-amber-400 hover:text-rose-400" />
            </Link>
          </div>
        </div>

      </aside>
    </>
  );
}
