"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { 
  Menu, 
  Search, 
  Bell, 
  User, 
  LogOut, 
  Lock, 
  HelpCircle, 
  ChevronDown, 
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle
} from "lucide-react";
import { vendorApi } from "@/lib/vendorApi";
import { getCurrentUser, getAuthToken, logout } from "@/lib/auth";
import GlobalSearch from "@/components/layout/GlobalSearch";

export default function TopNavbar({ onMenuClick }) {
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    const user = getCurrentUser();
    if (user) {
      setCurrentUser(user);
    }

    vendorApi.getProfile()
      .then(p => {
        if (p) {
          setCurrentUser(prev => ({
            ...prev,
            businessName: p.businessName || prev?.businessName,
            name: p.ownerName || prev?.name
          }));
        }
      })
      .catch(() => {});

    let active = true;
    const loadNotifications = () => {
      vendorApi.getNotifications()
        .then(res => {
          if (active) setNotifications(res);
        })
        .catch(() => {});
    };

    loadNotifications();
    const intervalId = setInterval(loadNotifications, 30000);
    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, []);

  const displayName = currentUser?.name || "Vendor Partner";
  const displayCompany = currentUser?.businessName && currentUser.businessName !== "Fleet Partner"
    ? currentUser.businessName
    : "Fleet Partner";
  const displayEmail = currentUser?.email || "vendor@grabrentals.com";
  const displayInitials = displayName
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase() || "VP";

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between shadow-2xs">
      
      {/* Left: Mobile Menu Button & Search */}
      <div className="flex items-center gap-2 sm:gap-4 flex-1 min-w-0 mr-2">
        <button
          onClick={onMenuClick}
          className="lg:hidden min-w-[40px] min-h-[40px] p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors flex items-center justify-center shrink-0"
          aria-label="Toggle Sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile Header Brand Logo */}
        <Link href="/vendor/dashboard" className="lg:hidden flex items-center shrink-0">
          <img
            src="/images/brand-logo.png"
            alt="Grab Rentals"
            className="h-8.5 w-auto object-contain drop-shadow-sm"
          />
        </Link>

        {/* Global Dynamic Search for Desktop */}
        <div className="relative max-w-md w-full hidden sm:block">
          <GlobalSearch />
        </div>

        {/* Mobile Search Input Overlay (Expandable) */}
        {mobileSearchOpen && (
          <div className="absolute inset-x-0 top-0 h-16 bg-white z-50 px-3.5 flex items-center gap-2 border-b border-slate-200 shadow-md sm:hidden animate-in fade-in duration-100">
            <div className="flex-1">
              <GlobalSearch isMobile autoFocus onClose={() => setMobileSearchOpen(false)} />
            </div>
            <button
              onClick={() => setMobileSearchOpen(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 shrink-0"
            >
              Close
            </button>
          </div>
        )}
      </div>

      {/* Right: Search Icon (Mobile), Role Badge, Notifications & Profile */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        
        {/* Mobile Search Trigger Button */}
        <button
          onClick={() => setMobileSearchOpen(true)}
          className="sm:hidden min-w-[40px] min-h-[40px] p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors flex items-center justify-center"
          aria-label="Open Search"
        >
          <Search className="w-4.5 h-4.5" />
        </button>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            onClick={() => {
              setNotificationsOpen(!notificationsOpen);
              setUserDropdownOpen(false);
            }}
            className="relative min-w-[40px] min-h-[40px] p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors flex items-center justify-center"
            aria-label="Notifications"
          >
            <Bell className="w-4.5 h-4.5" />
            {notifications.length > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 font-black text-[9px] flex items-center justify-center">
                {notifications.length}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <>
              <div
                className="fixed inset-0 z-30 bg-slate-950/20 backdrop-blur-2xs"
                onClick={() => setNotificationsOpen(false)}
              />
              <div className="fixed left-3 right-3 top-16 mt-1.5 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 w-auto sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl z-40 p-3.5 space-y-2.5 animate-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 px-1">
                  <span className="text-xs font-black text-slate-900">Notifications</span>
                  <Link
                    href="/vendor/notifications"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-[11px] font-bold text-amber-600 hover:text-amber-700"
                  >
                    View All
                  </Link>
                </div>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3 text-center">No new notifications</p>
                  ) : (
                    notifications.slice(0, 4).map((n) => (
                      <Link
                        key={n.id}
                        href={n.actionUrl}
                        onClick={() => setNotificationsOpen(false)}
                        className="block p-2.5 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                            n.statusBadge === "Accepted" || n.statusBadge === "Confirmed" ? "bg-emerald-500" :
                            n.statusBadge === "Assigned" ? "bg-indigo-500" :
                            n.statusBadge === "Declined" ? "bg-rose-500" :
                            n.statusBadge === "Not Selected" ? "bg-slate-400" :
                            "bg-amber-500"
                          }`} />
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 truncate">{n.title}</p>
                              {n.statusBadge && (
                                <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full border shrink-0 ${
                                  n.statusBadge === "Accepted" || n.statusBadge === "Confirmed"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : n.statusBadge === "Assigned"
                                      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                      : n.statusBadge === "Declined"
                                        ? "bg-rose-50 text-rose-700 border-rose-200"
                                        : n.statusBadge === "Not Selected"
                                          ? "bg-slate-100 text-slate-600 border-slate-200"
                                          : "bg-blue-50 text-blue-700 border-blue-200"
                                }`}>
                                  {n.statusBadge}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 line-clamp-2">{n.message}</p>
                            <p className="text-[10px] text-slate-400 font-medium">{n.time}</p>
                          </div>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            onClick={() => {
              setUserDropdownOpen(!userDropdownOpen);
              setNotificationsOpen(false);
            }}
            className="flex items-center gap-2 p-1 sm:p-1.5 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-200 cursor-pointer shrink-0 min-h-[40px]"
          >
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center font-black text-xs shrink-0">
              {displayInitials}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-black text-slate-900 leading-tight">{displayName}</p>
              <p className="text-[10px] text-slate-500 font-medium">{displayCompany}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block shrink-0" />
          </button>

          {userDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30 bg-slate-950/20 backdrop-blur-2xs"
                onClick={() => setUserDropdownOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-[260px] sm:w-60 bg-white border border-slate-200 rounded-2xl shadow-xl z-40 py-2 text-xs divide-y divide-slate-100 animate-in zoom-in-95 duration-150">
                <div className="px-4 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Signed in as</p>
                  <p className="font-bold text-slate-900 truncate">{displayEmail}</p>
                  <p className="text-[10px] text-amber-700 font-bold mt-0.5">Role: VENDOR PARTNER</p>
                </div>
                <div className="py-1">
                  <Link
                    href="/vendor/profile"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 font-semibold"
                  >
                    <User className="w-4 h-4 text-slate-400" /> Business Profile
                  </Link>
                  <Link
                    href="/vendor/change-password"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 font-semibold"
                  >
                    <Lock className="w-4 h-4 text-slate-400" /> Security Settings
                  </Link>
                  <Link
                    href="/vendor/support"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 font-semibold"
                  >
                    <HelpCircle className="w-4 h-4 text-slate-400" /> Partner Helpline (24/7)
                  </Link>
                </div>
                <div className="pt-1">
                  <Link
                    href="/login"
                    onClick={() => {
                      logout();
                      setUserDropdownOpen(false);
                    }}
                    className="flex items-center gap-2.5 px-4 py-2 text-rose-600 hover:bg-rose-50 font-bold"
                  >
                    <LogOut className="w-4 h-4" /> Log Out
                  </Link>
                </div>
              </div>
            </>
          )}
        </div>

      </div>

    </header>
  );
}
