"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { operationsApi } from "@/lib/operationsApi";
import { adminApi } from "@/lib/adminApi";
import {
  LayoutDashboard,
  CalendarCheck,
  PlusCircle,
  Car,
  UserCheck,
  GitPullRequest,
  Users,
  Navigation,
  CheckSquare,
  XSquare,
  Clock,
  MessageSquare,
  Building2,
  FileBarChart,
  Bell,
  User,
  KeyRound,
  LifeBuoy,
  ShieldCheck,
  CreditCard,
  RotateCcw,
  IndianRupee,
  MapPin,
  Sparkles,
  Star,
  AlertTriangle,
  Sliders,
  History,
  CheckCircle,
  Layers,
  Ticket,
  QrCode,
  Image as ImageIcon,
  X,
} from "lucide-react";

export const OPERATIONS_NAV = [
  {
    title: "Dispatch Command",
    items: [
      { label: "Dashboard", href: "/operations/dashboard", icon: LayoutDashboard },
      { label: "New Booking", href: "/operations/bookings/new", icon: PlusCircle },
      { label: "All Bookings", href: "/operations/bookings", icon: CalendarCheck },
      { label: "Pending Allocations", href: "/operations/bookings/pending", icon: Clock },
      // { label: "Customer Enquiries", href: "/admin/enquiries", icon: MessageSquare },
      // { label: "Search History", href: "/admin/search-history", icon: Navigation },
    ],
  },
  {
    title: "Fleet & Allocations",
    items: [
      { label: "Vehicles Roster", href: "/operations/vehicles", icon: Car },
      { label: "Chauffeur Roster", href: "/operations/drivers", icon: UserCheck },
      { label: "Assign Vehicle", href: "/operations/assignments/vehicle", icon: GitPullRequest },
    ],
  },
  {
    title: "Trip Tracking",
    items: [
      { label: "Active Trips", href: "/operations/trips/active", icon: Navigation, badge: "Live" },
      { label: "Completed Trips", href: "/operations/trips/completed", icon: CheckSquare },
      { label: "Cancelled Trips", href: "/operations/trips/cancelled", icon: XSquare },
      { label: "Rescheduled", href: "/operations/trips/rescheduled", icon: Clock },
    ],
  },
  {
    title: "Coordination & Insights",
    items: [
      { label: "Customer Requests", href: "/operations/customer-requests", icon: MessageSquare },
      // { label: "Vendor Coordination", href: "/operations/vendor-coordination", icon: Building2 },
      { label: "Operations Reports", href: "/operations/reports", icon: FileBarChart },
      { label: "Notifications", href: "/operations/notifications", icon: Bell },
    ],
  },
  /*
  {
    title: "Account",
    items: [
      { label: "My Profile", href: "/operations/profile", icon: User },
      { label: "Change Password", href: "/operations/change-password", icon: KeyRound },
      { label: "Ops Support", href: "/operations/support", icon: LifeBuoy },
    ],
  },
  */
];

export const ADMIN_NAV = [
  {
    title: "Main",
    items: [
      { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
      { label: "New Booking", href: "/admin/bookings/new", icon: PlusCircle },
      { label: "Bookings", href: "/admin/bookings", icon: CalendarCheck },
      { label: "Enquiries & Leads", href: "/admin/enquiries", icon: MessageSquare },
      { label: "Search History", href: "/admin/search-history", icon: Navigation },
      { label: "Vehicles Models", href: "/admin/vehicle-models", icon: Layers },
      { label: "Pricing Matrix", href: "/admin/pricing", icon: IndianRupee },
      { label: "One-Way Route Pricing", href: "/admin/one-way-routes", icon: Navigation },
      { label: "Driver Allowance", href: "/admin/driver-allowance", icon: UserCheck },
      { label: "GST & Add-on Pricing", href: "/admin/settings", icon: Sliders },
      { label: "Coupons & Offers", href: "/admin/coupons", icon: Ticket },
      { label: "Banners & Promos", href: "/admin/banners", icon: Sparkles },
      { label: "Hero Banners CMS", href: "/admin/hero-sections", icon: ImageIcon },
      { label: "UPI & Payment QR", href: "/admin/upi-settings", icon: QrCode },
      { label: "Vendors", href: "/admin/vendors", icon: Building2 },
      { label: "Customers", href: "/admin/customers", icon: Users },
      { label: "Users", href: "/admin/operations-users", icon: ShieldCheck },
    ],
  },
  {
    title: "Fleet & Operations",
    items: [
      { label: "Platform Vehicles", href: "/admin/vehicles", icon: Car },
      { label: "Platform Drivers", href: "/admin/drivers", icon: UserCheck },
    ],
  },
  /*
  {
    title: "Financials",
    items: [
      { label: "Payments", href: "/admin/payments", icon: CreditCard },
      { label: "Refunds Queue", href: "/admin/refunds", icon: RotateCcw },
    ],
  },
  {
    title: "Platform Configuration",
    items: [
      { label: "Cities & Hubs", href: "/admin/locations", icon: MapPin },
      { label: "Rental Services", href: "/admin/services", icon: Sparkles },
      { label: "Customer Reviews", href: "/admin/reviews", icon: Star },
      { label: "Complaints & Grievances", href: "/admin/complaints", icon: AlertTriangle },
      { label: "Platform Reports", href: "/admin/reports", icon: FileBarChart },
    ],
  },
  */
  {
    title: "System & Security",
    items: [
      { label: "All Users", href: "/admin/users", icon: Users },
      { label: "Audit Logs", href: "/admin/audit-logs", icon: History },
    ],
  },
];


export function Sidebar({ role = "OPERATIONS", isOpen = true, onClose }) {
  const pathname = usePathname();
  const navSections = role === "ADMIN" ? ADMIN_NAV : OPERATIONS_NAV;
  const isOps = role === "OPERATIONS";

  const [counts, setCounts] = useState({
    pendingAllocations: 0,
    activeTrips: 0,
    pendingApprovals: 0,
  });

  useEffect(() => {
    let isMounted = true;
    async function loadCounts() {
      try {
        if (role === "OPERATIONS") {
          const res = await operationsApi.getKPIs();
          if (isMounted && res?.data) {
            setCounts((prev) => ({
              ...prev,
              pendingAllocations: res.data.pendingAllocations || 0,
              activeTrips: res.data.activeTrips || 0,
            }));
          }
        } else if (role === "ADMIN") {
          const res = await adminApi.getVendors();
          if (isMounted && res?.data) {
            const pending = res.data.filter(
              (v) => v.status === "PENDING_APPROVAL" || v.status === "PENDING"
            ).length;
            setCounts((prev) => ({
              ...prev,
              pendingApprovals: pending,
            }));
          }
        }
      } catch {
        // silent
      }
    }
    loadCounts();
    return () => {
      isMounted = false;
    };
  }, [role, pathname]);

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={cn(
          "fixed top-0 bottom-0 left-0 z-40 w-64 bg-[#003c80] text-white/90 flex flex-col transition-transform duration-200 ease-in-out border-r border-[#01284f]",
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 bg-[#01284f]/80">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div className="bg-white rounded-xl p-1 shadow-xs shrink-0">
              <img
                src="/images/brand-logo.png"
                alt="Grab Rentals"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div>
              <div className="font-extrabold text-white text-sm tracking-tight flex items-center gap-1.5">
                <span>Grab Rentals</span>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {isOps ? "Operations Portal" : "Admin Console"}
              </div>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="lg:hidden w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0 -mr-1"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Role Pill */}
        <div className="px-4 py-2.5 bg-[#01284f]/50 border-b border-white/10 flex items-center justify-between text-xs">
          <span className="text-[11px] text-white/75">Current Role</span>
          <span
            className={cn(
              "text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border",
              isOps
                ? "bg-[#ff850d]/20 text-[#ff850d] border-[#ff850d]/40"
                : "bg-white/15 text-white border-white/30"
            )}
          >
            {isOps ? "Operations Staff" : "System Admin"}
          </span>
        </div>

        {/* Scrollable Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-6 no-scrollbar">
          {navSections.map((section, idx) => (
            <div key={idx}>
              <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-white/60">
                {section.title}
              </div>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const itemPath = item.href.split("?")[0];
                  const hasCreateParam = item.href.includes("create=true");
                  const isActive = hasCreateParam
                    ? pathname === itemPath && typeof window !== "undefined" && window.location.search.includes("create=true")
                    : pathname === item.href ||
                      (item.href !== "/operations/dashboard" &&
                        item.href !== "/admin/dashboard" &&
                        itemPath !== "/admin/bookings" &&
                        itemPath !== "/operations/bookings" &&
                        pathname.startsWith(item.href)) ||
                      ((item.href === "/admin/bookings" || item.href === "/operations/bookings") &&
                        pathname === itemPath &&
                        (typeof window === "undefined" || !window.location.search.includes("create=true")));

                  let badgeText = item.badge;
                  if (item.href === "/operations/bookings/pending") {
                    badgeText = counts.pendingAllocations > 0 ? String(counts.pendingAllocations) : null;
                  } else if (item.href === "/operations/trips/active") {
                    badgeText = counts.activeTrips > 0 ? String(counts.activeTrips) : null;
                  } else if (item.href === "/admin/vendors") {
                    badgeText = counts.pendingApprovals > 0 ? String(counts.pendingApprovals) : null;
                  }

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => {
                        if (hasCreateParam && typeof window !== "undefined") {
                          window.dispatchEvent(new CustomEvent("open-create-booking"));
                        }
                        if (window.innerWidth < 1024 && onClose) onClose();
                      }}
                      className={cn(
                        "group flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150",
                        isActive
                          ? "bg-[#ff850d] text-white font-semibold shadow-sm"
                          : "text-white/80 hover:text-white hover:bg-white/10"
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon
                          className={cn(
                            "w-4 h-4 shrink-0 transition-colors",
                            isActive
                              ? "text-white"
                              : "text-white/65 group-hover:text-white"
                          )}
                        />
                        <span>{item.label}</span>
                      </div>
                      {badgeText && (
                        <span
                          className={cn(
                            "text-[10px] font-bold px-1.5 py-0.2 rounded-full",
                            isActive
                              ? "bg-white/25 text-white"
                              : "bg-white/15 text-white group-hover:bg-white/25"
                          )}
                        >
                          {badgeText}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer info */}
        <div className="p-3 border-t border-white/10 bg-[#01284f]/70 text-[11px] text-white/75 flex items-center justify-between">
          <span>Grab Rentals v2.4</span>
          <span className="inline-flex items-center gap-1 text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            Online
          </span>
        </div>
      </aside>
    </>
  );
}
