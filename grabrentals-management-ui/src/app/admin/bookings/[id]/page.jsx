"use client";

import { use, useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { operationsApi } from "@/lib/operationsApi";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, Badge, NumberPlate } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ScenarioInvoiceModal } from "@/components/bookings/ScenarioInvoiceModal";
import { TripClosingModal } from "@/components/bookings/TripClosingModal";
import { Toast } from "@/components/ui/Toast";
import { LoadingAnimation } from "@/components/ui/LoadingAnimation";
import { formatINR, getStatusStyle, printDocumentPdf, SCENARIO_2_ENABLED } from "@/lib/utils";
import {
  ArrowLeft,
  Printer,
  Loader2,
  Car,
  MapPin,
  Calendar,
  Clock,
  User,
  Phone,
  Mail,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CreditCard,
  Receipt,
  KeyRound,
  Sparkles,
  Luggage,
  Languages,
  Fuel,
  Copy,
  Check,
  Search,
  Navigation,
  RefreshCw,
  FileText,
  ChevronRight,
  Info,
  DollarSign,
  TrendingUp,
  Tag,
  Camera,
  Gauge,
  ZoomIn,
  X,
  ExternalLink,
  Banknote,
  FileCheck,
  MessageSquare
} from "lucide-react";

function formatDateTime(val) {
  if (!val) return { date: "—", time: "" };
  try {
    const dt = new Date(val);
    if (isNaN(dt.getTime())) return { date: String(val), time: "" };
    const date = dt.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    const time = dt.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    return { date, time };
  } catch {
    return { date: String(val), time: "" };
  }
}

function parseSpecialInstructions(spec) {
  if (!spec || typeof spec !== "string") return {};
  const res = {};

  const vehicle = spec.match(/Vehicle:\s*([^|]+)/i)?.[1]?.trim();
  if (vehicle) res.vehicleModel = vehicle;

  const image = spec.match(/Image:\s*([^|]+)/i)?.[1]?.trim();
  if (image) res.vehicleImage = image;

  const fuel = spec.match(/Fuel:\s*([^|]+)/i)?.[1]?.trim();
  if (fuel) res.fuelType = fuel;

  const distance = spec.match(/Distance:\s*(\d+)/i)?.[1]?.trim();
  if (distance) res.distanceKm = Number(distance);

  const duration = spec.match(/Est\.\s*Duration:\s*([^|]+)/i)?.[1]?.trim();
  if (duration) res.duration = duration;

  const rate = spec.match(/Rate:\s*₹?([0-9.]+)/i)?.[1]?.trim();
  if (rate) res.perKmRate = Number(rate);

  const baseFare = spec.match(/BaseFare:\s*₹?([0-9.]+)/i)?.[1]?.trim();
  if (baseFare) res.baseFare = Number(baseFare);

  const driverAllowance = spec.match(/DriverAllowance:\s*₹?([0-9.]+)/i)?.[1]?.trim();
  if (driverAllowance) res.driverAllowance = Number(driverAllowance);

  const driverAllowanceLabel = spec.match(/DriverAllowance:\s*₹?[0-9.]+\s*\(([^)]+)\)/i)?.[1]?.trim();
  if (driverAllowanceLabel) res.driverAllowanceLabel = driverAllowanceLabel;

  const taxes = spec.match(/Taxes:\s*₹?([0-9.]+)/i)?.[1]?.trim();
  if (taxes) res.taxes = Number(taxes);

  const taxLabel = spec.match(/Taxes:\s*₹?[0-9.]+\s*\(([^)]+)\)/i)?.[1]?.trim();
  if (taxLabel) res.taxLabel = taxLabel;

  const fastagToll = spec.match(/FASTag\s*Toll:\s*₹?([0-9.]+)/i)?.[1]?.trim();
  if (fastagToll) res.tollPrice = Number(fastagToll);

  const pkg = spec.match(/Package:\s*([^|]+)/i)?.[1]?.trim();
  if (pkg) res.packageLabel = pkg;

  const coupon = spec.match(/Coupon Applied:\s*([^|]+)/i)?.[1]?.trim();
  if (coupon) res.couponInfo = coupon;

  const addons = [];
  if (/Expressway Fastag/i.test(spec)) {
    const fee = spec.match(/Expressway Fastag Included\s*\(₹?([0-9.]+)\)/i)?.[1];
    addons.push({ label: "Expressway FASTag Included", fee: fee ? Number(fee) : 350 });
  }
  if (/Language Chauffeur/i.test(spec)) {
    const lang = spec.match(/Language Chauffeur\s*\(([^)]+)\)\s*\(₹?([0-9.]+)\)/i);
    addons.push({ label: `Language Chauffeur (${lang?.[1] || "Selected"})`, fee: lang?.[2] ? Number(lang[2]) : 199 });
  }
  if (/Luggage Carrier/i.test(spec)) {
    const fee = spec.match(/Luggage Carrier Added\s*\(₹?([0-9.]+)\)/i)?.[1];
    addons.push({ label: "Rooftop Luggage Carrier", fee: fee ? Number(fee) : 249 });
  }
  if (/Less than 3 years/i.test(spec)) {
    const fee = spec.match(/Less than 3 years Old Vehicle\s*\(₹?([0-9.]+)\)/i)?.[1];
    addons.push({ label: "Brand New Vehicle (< 3 Yrs)", fee: fee ? Number(fee) : 299 });
  }
  res.addons = addons;

  // Custom customer notes
  const segments = spec.split("|").map(s => s.trim()).filter(Boolean);
  const customNotes = segments.filter(s =>
    !s.startsWith("Vehicle:") &&
    !s.startsWith("Image:") &&
    !s.startsWith("Fuel:") &&
    !s.startsWith("Distance:") &&
    !s.startsWith("Est. Duration:") &&
    !s.startsWith("Rate:") &&
    !s.startsWith("BaseFare:") &&
    !s.startsWith("DriverAllowance:") &&
    !s.startsWith("Taxes:") &&
    !s.startsWith("FASTag Toll:") &&
    !s.startsWith("Package:") &&
    !s.startsWith("Intermediate Stops:") &&
    !s.startsWith("Coupon Applied:") &&
    !s.includes("Expressway Fastag") &&
    !s.includes("Language Chauffeur") &&
    !s.includes("Luggage Carrier") &&
    !s.includes("Less than 3 years")
  );
  if (customNotes.length > 0) {
    res.customerNotes = customNotes.join(" • ");
  }

  return res;
}

export default function AdminBookingDetailPage({ params }) {
  const unwrappedParams = use(params);
  const id = unwrappedParams.id;
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const [printingDutySlip, setPrintingDutySlip] = useState(false);
  const [printingTaxInvoice, setPrintingTaxInvoice] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isTripClosingModalOpen, setIsTripClosingModalOpen] = useState(false);
  const [previewProof, setPreviewProof] = useState(null);

  // Allocation Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [availableVehicles, setAvailableVehicles] = useState([]);
  const [availableDrivers, setAvailableDrivers] = useState([]);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [assignChauffeurNow, setAssignChauffeurNow] = useState(false);
  const [vehicleTab, setVehicleTab] = useState("MATCHING");
  const [vehicleSearch, setVehicleSearch] = useState("");
  const [loadingFleet, setLoadingFleet] = useState(false);
  const [submittingAllocation, setSubmittingAllocation] = useState(false);
  const [acceptedVehicleSelections, setAcceptedVehicleSelections] = useState({});
  const [assigningAcceptedVendorId, setAssigningAcceptedVendorId] = useState(null);
  const [acceptedVendorSearch, setAcceptedVendorSearch] = useState("");
  const [editingPayout, setEditingPayout] = useState(false);
  const [payoutPercentInput, setPayoutPercentInput] = useState("");
  const [payoutAmountInput, setPayoutAmountInput] = useState("");
  const [savingPayout, setSavingPayout] = useState(false);

  const loadBooking = () => {
    operationsApi.getBookingById(id)
      .then((res) => {
        if (res?.data) setBooking(res.data);
      })
      .catch((err) => console.error("Failed to load booking details:", err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let ignore = false;
    operationsApi.getBookingById(id)
      .then((res) => {
        if (!ignore && res?.data) {
          setBooking(res.data);
        }
      })
      .catch((err) => {
        console.error("Failed to load booking details:", err);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [id]);


  const handleSendScenarioInvoice = async (scenario) => {
    if (sendingWhatsApp) return;
    try {
      setSendingWhatsApp(true);
      const res = await operationsApi.sendScenarioInvoice(
        booking.rawId || booking.id || id,
        scenario,
        booking.customerPhone || booking.passengerPhone
      );
      if (res && res.error) {
        setToast({ show: true, type: "error", message: res.error.message || "Failed to dispatch WhatsApp document" });
      } else {
        const scenarioLabel =
          scenario === 1
            ? "Booking Estimate"
            : scenario === 2
            ? "Booking Confirmation"
            : "Final Tax Invoice";
        const confirmationMessage =
          typeof res?.data === "string" && res.data.trim()
            ? res.data.trim()
            : `${scenarioLabel} dispatched to ${booking.customerPhone || booking.passengerPhone || "customer"} via WhatsApp!`;
        setToast({
          show: true,
          type: "success",
          message: confirmationMessage,
        });
      }
    } catch (err) {
      setToast({ show: true, type: "error", message: err?.message || "Failed to dispatch WhatsApp document" });
    } finally {
      setSendingWhatsApp(false);
    }
  };

  const handleSendBookingBill = () => handleSendScenarioInvoice(1);
  const handleSendTripInvoice = () => handleSendScenarioInvoice(3);

  const handleCopy = (text) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!booking) return;
    if (newStatus === "COMPLETED") {
      setIsTripClosingModalOpen(true);
      return;
    }
    if (newStatus === "ASSIGNED_TO_VENDOR") {
      openAllocateModal();
      return;
    }
    setUpdatingStatus(true);
    try {
      const targetId = booking.rawId || booking.id;
      await operationsApi.updateTripStatus(targetId, newStatus);
      setToast({
        type: "success",
        message: `Booking status updated to ${newStatus}!`,
      });
      await loadBooking();
    } catch (err) {
      console.error("Status update failed:", err);
      setToast({
        type: "error",
        message: "Failed to update booking status.",
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Open Allocation Modal
  const openAllocateModal = async () => {
    if (!booking) return;
    if (booking.status === "PENDING_PAYMENT_VERIFICATION" || booking.paymentStatus === "UNDER_REVIEW") {
      setToast({
        type: "warning",
        message: "Payment verification is required before allocating fleet. Please verify the customer's payment first.",
      });
      return;
    }

    setSelectedVehicle(null);
    setSelectedDriver(null);
    setAssignChauffeurNow(false);
    setVehicleSearch("");
    setVehicleTab("MATCHING");
    setIsModalOpen(true);
    setLoadingFleet(true);

    try {
      const [vehRes, drvRes] = await Promise.all([
        operationsApi.getVehicles("AVAILABLE"),
        operationsApi.getDrivers("AVAILABLE"),
      ]);
      const vList = vehRes.data || [];
      setAvailableVehicles(vList);
      setAvailableDrivers(drvRes.data || []);

      const reqCat = (booking.vehicleCategory || "").trim().toUpperCase();
      const match = vList.find((v) => (v.category || v.vehicleType || "").trim().toUpperCase() === reqCat);
      if (match) {
        setSelectedVehicle(match);
      } else if (vList.length > 0) {
        setSelectedVehicle(vList[0]);
        setVehicleTab("ALL");
      }
    } catch (err) {
      console.error("Failed to load available fleet:", err);
      setToast({ type: "error", message: "Failed to load available fleet." });
    } finally {
      setLoadingFleet(false);
    }
  };

  const handleConfirmAllocation = async () => {
    if (!booking || !selectedVehicle) {
      setToast({
        type: "warning",
        message: "Please select an available vehicle to allocate.",
      });
      return;
    }

    setSubmittingAllocation(true);
    try {
      const bId = booking.rawId || booking.id;
      const vId = selectedVehicle.rawId || selectedVehicle.id;

      if (assignChauffeurNow && selectedDriver) {
        const dId = selectedDriver.rawId || selectedDriver.id;
        await operationsApi.assignVehicleAndDriver(bId, vId, dId);
        setToast({
          type: "success",
          message: `Vehicle ${selectedVehicle.model} (${selectedVehicle.registrationNumber}) & chauffeur ${selectedDriver.name} allocated!`,
        });
      } else {
        await operationsApi.assignVehicle(bId, vId);
        setToast({
          type: "success",
          message: `Vehicle ${selectedVehicle.model} (${selectedVehicle.registrationNumber}) allocated! Routed to Fleet Partner to assign chauffeur.`,
        });
      }

      setIsModalOpen(false);
      await loadBooking();
    } catch (err) {
      console.error("Allocation failed:", err);
      setToast({
        type: "error",
        message: "Failed to allocate fleet. Please try again.",
      });
    } finally {
      setSubmittingAllocation(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <LoadingAnimation title="Loading Booking Details..." subtitle="Fetching telemetry, route ledger and settlement records" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="py-16 text-center text-sm text-slate-500 max-w-md mx-auto">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-800">Booking Record Not Found</h3>
        <p className="text-xs text-slate-500 mt-1 mb-6">
          The requested booking reference does not exist or has been archived.
        </p>
        <Link href="/admin/bookings">
          <Button variant="secondary" size="sm" icon={ArrowLeft}>
            Back to Bookings
          </Button>
        </Link>
      </div>
    );
  }

  const specParsed = parseSpecialInstructions(booking.specialInstructions);
  const statusStyle = getStatusStyle(booking.status);
  const fare = Number(booking.fare || booking.totalFare || 0);
  const advance = Number(booking.advancePaid || 0);
  const due = Number(booking.dueAmount != null ? booking.dueAmount : Math.max(0, fare - advance));
  const vendorPayout = Number(booking.vendorPayout != null ? booking.vendorPayout : Math.round(fare * 0.70));
  const platformMargin = Math.max(0, fare - vendorPayout);

  const pickupDt = formatDateTime(booking.pickupDateTime || booking.startDate);
  const returnDt = booking.returnDateTime ? formatDateTime(booking.returnDateTime) : null;
  const vendorDisplay = (booking.vendorBusinessName || booking.vendorName)
    ? `${booking.vendorBusinessName || booking.vendorName}${booking.vendorPhone ? ` (${booking.vendorPhone})` : ""}`
    : "Unallocated (In Dispatch Queue)";

  const rawTripType = (booking.tripType || "ONE_WAY").toUpperCase();
  const isRoundTrip = rawTripType.includes("ROUND");
  const isLocal = rawTripType.includes("HOURLY") || rawTripType.includes("LOCAL");
  const isAirport = rawTripType.includes("AIRPORT");

  const tripTypeLabel = isLocal
    ? "Local Hourly Rental"
    : isAirport
    ? "Airport Transfer"
    : isRoundTrip
    ? "Round Trip"
    : "One Way";

  const rawStops = booking.stops || "";
  const stopsList = Array.isArray(rawStops)
    ? rawStops.filter(Boolean)
    : (typeof rawStops === "string" && rawStops.trim()
        ? rawStops.split("|").map(s => s.trim()).filter(Boolean)
        : []);

  const bookingCategory = (booking.vehicleCategory || "").toUpperCase();
  const matchingVehicles = availableVehicles.filter(
    (v) => (v.category || v.vehicleType || "").toUpperCase() === bookingCategory
  );
  const displayedVehicles = (
    vehicleTab === "MATCHING" ? matchingVehicles : availableVehicles
  ).filter((v) => {
    if (!vehicleSearch.trim()) return true;
    const q = vehicleSearch.toLowerCase().trim();
    return (
      v.model?.toLowerCase().includes(q) ||
      v.registrationNumber?.toLowerCase().includes(q) ||
      v.vendorName?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {toast && (
        <Toast
          type={toast.type}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}

      {/* Top Page Header */}
      <PageHeader
        title={`Booking #${booking.bookingReference || booking.id}`}
        subtitle={`Logged on ${pickupDt.date} • Vendor Partner: ${vendorDisplay}`}
        breadcrumbs={[
          { label: "Admin", href: "/admin/dashboard" },
          { label: "Bookings", href: "/admin/bookings" },
          { label: booking.bookingReference || booking.id },
        ]}
        action={
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
            <Link href="/admin/bookings" className="w-full sm:w-auto">
              <Button variant="secondary" size="sm" icon={ArrowLeft} className="w-full justify-center">
                Back to Ledger
              </Button>
            </Link>

            {booking.status !== "COMPLETED" && booking.status !== "CANCELLED" && (booking.status === "PENDING_PAYMENT_VERIFICATION" || booking.paymentStatus === "UNDER_REVIEW") ? (
              <Button
                variant="secondary"
                size="sm"
                icon={Car}
                disabled
                title="Payment verification required before allocating fleet"
                className="opacity-40 cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200 w-full justify-center"
              >
                Verification Required
              </Button>
            ) : booking.status === "COMPLETED" || booking.status === "CANCELLED" ? null : booking.status === "PENDING_ALLOCATION" || booking.status === "REASSIGN_REQUIRED" ? (
              <Button
                variant="primary"
                size="sm"
                icon={Car}
                onClick={openAllocateModal}
                className="bg-blue-600 hover:bg-blue-700 text-white shadow-xs font-bold w-full justify-center"
              >
                Allocate Fleet Asset
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                onClick={openAllocateModal}
                className="w-full justify-center"
              >
                Reassign Fleet
              </Button>
            )}
          </div>
        }
      />

      {/* Document & WhatsApp Action Toolbar */}
      <div className="p-3 sm:p-3.5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            icon={FileText}
            onClick={() => setIsInvoiceModalOpen(true)}
            className="border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 font-bold justify-center"
          >
            Preview Invoices
          </Button>
          {SCENARIO_2_ENABLED && (
            <Button
              variant="outline"
              size="sm"
              icon={printingDutySlip ? Loader2 : Printer}
              disabled={printingDutySlip}
              onClick={async () => {
                if (printingDutySlip) return;
                setPrintingDutySlip(true);
                try {
                  // Strictly prints the official Booking Confirmation & Duty Slip (Scenario 2)
                  await printDocumentPdf(booking?.bookingReference || booking?.id || id, 2);
                } finally {
                  setPrintingDutySlip(false);
                }
              }}
              className="justify-center"
            >
              {printingDutySlip ? "Preparing Duty Slip..." : "Print Duty Slip"}
            </Button>
          )}
          {/* Print Tax Invoice commented out as requested */}
          {/* {booking?.status === "COMPLETED" && (
            <Button
              variant="outline"
              size="sm"
              icon={printingTaxInvoice ? Loader2 : FileCheck}
              disabled={printingTaxInvoice}
              onClick={async () => {
                if (printingTaxInvoice) return;
                setPrintingTaxInvoice(true);
                try {
                  await printDocumentPdf(booking?.bookingReference || booking?.id || id, 3);
                } finally {
                  setPrintingTaxInvoice(false);
                }
              }}
              className="border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 font-bold justify-center"
            >
              {printingTaxInvoice ? "Preparing Tax Invoice..." : "Print Tax Invoice"}
            </Button>
          )} */}
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full md:w-auto pt-2 sm:pt-0 border-t border-slate-100 sm:border-0">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block sm:inline">
            WhatsApp Dispatch:
          </span>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              icon={MessageSquare}
              disabled={sendingWhatsApp}
              onClick={() => handleSendScenarioInvoice(1)}
              className="border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800 font-medium justify-center text-xs"
            >
              <span className="hidden sm:inline">WhatsApp </span>Estimate
            </Button>
            {SCENARIO_2_ENABLED && (
              <Button
                variant="outline"
                size="sm"
                icon={MessageSquare}
                disabled={sendingWhatsApp}
                onClick={() => handleSendScenarioInvoice(2)}
                className="border-purple-200 text-purple-700 hover:bg-purple-50 hover:text-purple-800 font-medium justify-center text-xs"
              >
                <span className="hidden sm:inline">WhatsApp </span>Confirmed
              </Button>
            )}
            {booking.status === "COMPLETED" && (
              <Button
                variant="outline"
                size="sm"
                icon={MessageSquare}
                disabled={sendingWhatsApp}
                onClick={() => handleSendScenarioInvoice(3)}
                className="col-span-2 sm:col-span-1 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 font-bold justify-center text-xs"
              >
                <span className="hidden sm:inline">WhatsApp </span>Tax Invoice
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Vendor Acceptances (Multi-Vendor Broadcast Bids) */}
      {Array.isArray(booking.vendorAcceptances) && booking.vendorAcceptances.length > 0 && (() => {
        const q = acceptedVendorSearch.trim().toLowerCase();
        const filteredAcceptances = q
          ? booking.vendorAcceptances.filter((acc) =>
              (acc.vendorBusinessName || "").toLowerCase().includes(q) ||
              (acc.vendorName || "").toLowerCase().includes(q) ||
              (acc.vendorPhone || "").toLowerCase().includes(q) ||
              (acc.vendorCity || "").toLowerCase().includes(q) ||
              (acc.matchingVehicles || []).some((v) =>
                (v.registrationNumber || "").toLowerCase().includes(q) ||
                (v.model || "").toLowerCase().includes(q)
              )
            )
          : booking.vendorAcceptances;

        return (
          <div className="bg-white rounded-2xl border border-emerald-200/90 shadow-2xs p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  Vendor Acceptances ({booking.vendorAcceptances.length})
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Vendor Payout: {formatINR(vendorPayout)}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Earliest responses shown first. Search &amp; select one vendor to assign their vehicle (or use Allocate Fleet Asset above).
                </p>
              </div>
              {booking.vendorAcceptances.length > 2 && (
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={acceptedVendorSearch}
                    onChange={(e) => setAcceptedVendorSearch(e.target.value)}
                    placeholder="Search vendor, phone, reg..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 font-medium text-slate-900"
                  />
                </div>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto pr-1 space-y-2">
              {filteredAcceptances.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No matching accepted vendors found.</p>
              ) : (
                filteredAcceptances.map((acc) => {
                  const vehiclesForVendor = Array.isArray(acc.matchingVehicles) ? acc.matchingVehicles : [];
                  const chosenVehId = acceptedVehicleSelections[acc.vendorId] || acc.vehicleId || (vehiclesForVendor[0]?.id || "");
                  const canAssign = (booking.status === "PENDING_ALLOCATION" || booking.status === "REASSIGN_REQUIRED") && acc.status === "ACCEPTED";
                  const isSelected = acc.status === "SELECTED";
                  const accTime = acc.acceptedAt ? formatDateTime(acc.acceptedAt) : null;
                  return (
                    <div
                      key={acc.id || acc.vendorId}
                      className={`p-3 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        isSelected
                          ? "bg-emerald-50/70 border-emerald-300"
                          : "bg-slate-50/70 border-slate-200"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-black text-slate-900 truncate">
                            {acc.vendorBusinessName || acc.vendorName}
                          </p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isSelected
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : acc.status === "NOT_SELECTED"
                                ? "bg-slate-100 text-slate-500 border-slate-200"
                                : "bg-blue-50 text-blue-700 border-blue-200"
                          }`}>
                            {acc.status}
                          </span>
                          {accTime && (
                            <span className="text-[10px] text-slate-400 font-medium">
                              Accepted {accTime.date} {accTime.time}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {acc.vendorName} {acc.vendorPhone ? `• ${acc.vendorPhone}` : ""} {acc.vendorCity ? `• ${acc.vendorCity}` : ""}
                        </p>
                      </div>

                      {canAssign && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 lg:w-[430px]">
                          {vehiclesForVendor.length === 0 ? (
                            <p className="text-[11px] text-amber-700 font-semibold">
                              No active {booking.vehicleCategory || ""} vehicles. Use Manual Assign.
                            </p>
                          ) : (
                            <>
                              <select
                                value={chosenVehId}
                                onChange={(e) => setAcceptedVehicleSelections((prev) => ({ ...prev, [acc.vendorId]: e.target.value }))}
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                              >
                                {vehiclesForVendor.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.model} ({v.registrationNumber}) • {v.fuelType || "Diesel"} • {v.status}
                                  </option>
                                ))}
                              </select>
                              <Button
                                variant="primary"
                                size="sm"
                                icon={CheckCircle2}
                                disabled={!chosenVehId || assigningAcceptedVendorId === acc.vendorId}
                                onClick={async () => {
                                  setAssigningAcceptedVendorId(acc.vendorId);
                                  try {
                                    await operationsApi.assignAcceptedVendor(booking.bookingReference || booking.id, {
                                      vendorId: acc.vendorId,
                                      vehicleId: chosenVehId,
                                    });
                                    setToast({
                                      type: "success",
                                      message: `Assigned ${acc.vendorBusinessName || acc.vendorName} & vehicle to #${booking.bookingReference || booking.id}!`,
                                    });
                                    loadBooking();
                                  } catch (err) {
                                    setToast({
                                      type: "error",
                                      message: err?.response?.data?.message || "Failed to assign accepted vendor.",
                                    });
                                  } finally {
                                    setAssigningAcceptedVendorId(null);
                                  }
                                }}
                                className="justify-center bg-emerald-600 hover:bg-emerald-700 text-white font-bold whitespace-nowrap"
                              >
                                {assigningAcceptedVendorId === acc.vendorId ? "Assigning..." : "Choose & Assign"}
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* Vendor Cancellation / Reassign Required Banner */}
      {(booking.vendorDeclineReason || String(booking.status || "").toUpperCase() === "REASSIGN_REQUIRED") && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider text-rose-800">
                Vendor Cancelled — Re-broadcasted to Fleet
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                REASSIGN REQUIRED
              </span>
            </div>
            <p className="text-sm text-rose-900 font-semibold break-words">
              {booking.vendorDeclineReason || "Assigned vendor withdrew from this booking."}
            </p>
            <p className="text-xs text-rose-700">
              This booking has been automatically re-opened for other eligible vendors. New vendor acceptances will appear below.
            </p>
          </div>
        </div>
      )}

      {/* Key Financial & Route Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Gross Tariff</span>
            <DollarSign className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {formatINR(fare)}
          </div>
          <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
            {booking.paymentStatus === "FULL_PAID" || booking.paymentStatus === "PAID"
              ? "100% Full Advance Paid"
              : booking.paymentStatus === "ADVANCE_PAID"
              ? "Partially Paid"
              : booking.paymentStatus === "UNDER_REVIEW"
              ? "Payment Under Review"
              : "Payment Pending"}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Advance Collected</span>
            <CreditCard className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-700 tracking-tight">
            {formatINR(advance)}
          </div>
          <div className="text-[11px] text-slate-500">
            Due Balance: <strong className={due > 0 ? "text-amber-700" : "text-slate-800"}>{formatINR(due)}</strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Vendor Payout</span>
            <div className="flex items-center gap-1.5">
              {!editingPayout && (
                <button
                  type="button"
                  onClick={() => {
                    const amt = Math.round(vendorPayout);
                    const pct = fare > 0 ? ((amt / fare) * 100).toFixed(1) : "0";
                    setPayoutAmountInput(String(amt));
                    setPayoutPercentInput(String(pct));
                    setEditingPayout(true);
                  }}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-colors cursor-pointer"
                >
                  Edit
                </button>
              )}
              <TrendingUp className="w-4 h-4 text-slate-400" />
            </div>
          </div>

          {!editingPayout ? (
            <>
              <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {formatINR(vendorPayout)}
              </div>
              <div className="text-[11px] text-slate-500">
                Platform Margin: <strong className="text-slate-800">{formatINR(platformMargin)}</strong>
                {fare > 0 && (
                  <span className="ml-1.5 text-[10px] font-bold text-slate-400">
                    ({((vendorPayout / fare) * 100).toFixed(1)}%)
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-2 pt-0.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Percent (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={payoutPercentInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPayoutPercentInput(val);
                      const num = parseFloat(val);
                      if (!isNaN(num) && fare > 0) {
                        setPayoutAmountInput(String(Math.round((fare * num) / 100)));
                      }
                    }}
                    className="w-full px-2 py-1 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Amount (₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={payoutAmountInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPayoutAmountInput(val);
                      const num = parseFloat(val);
                      if (!isNaN(num) && fare > 0) {
                        setPayoutPercentInput(((num / fare) * 100).toFixed(1));
                      }
                    }}
                    className="w-full px-2 py-1 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 text-slate-900"
                  />
                </div>
              </div>
              <div className="text-[10px] text-slate-500">
                Margin: <strong className="text-slate-800">{formatINR(Math.max(0, fare - (parseFloat(payoutAmountInput) || 0)))}</strong>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingPayout}
                  onClick={async () => {
                    const numAmt = parseFloat(payoutAmountInput);
                    if (isNaN(numAmt) || numAmt < 0) {
                      setToast({ type: "error", message: "Enter a valid payout amount." });
                      return;
                    }
                    setSavingPayout(true);
                    try {
                      await operationsApi.updateVendorPayout(booking.bookingReference || booking.id, numAmt);
                      setToast({ type: "success", message: `Vendor payout updated to ${formatINR(numAmt)}!` });
                      setEditingPayout(false);
                      loadBooking();
                    } catch (err) {
                      setToast({ type: "error", message: err?.response?.data?.message || "Failed to update vendor payout." });
                    } finally {
                      setSavingPayout(false);
                    }
                  }}
                  className="flex-1 py-1 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                >
                  {savingPayout ? "Saving..." : "Save"}
                </button>
                <button
                  type="button"
                  disabled={savingPayout}
                  onClick={() => setEditingPayout(false)}
                  className="py-1 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Route Scope</span>
            <Navigation className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-base sm:text-lg font-black text-slate-900 truncate tracking-tight">
            {specParsed.distanceKm ? `${specParsed.distanceKm} km` : "Standard Route"}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold truncate">
            {tripTypeLabel} {specParsed.duration ? `• ${specParsed.duration}` : ""}
          </div>
        </div>
      </div>

      {/* Status Management & Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Workflow Status</span>
            <span className={`inline-flex items-center text-xs px-3 py-1 rounded-full font-bold border ${statusStyle.bg}`}>
              {statusStyle.label}
            </span>
          </div>

          <div className="h-6 w-px bg-slate-200 hidden sm:block"></div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Booking Reference</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-black text-slate-900 text-xs bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                {booking.bookingReference || booking.id}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(booking.bookingReference || booking.id)}
                className="text-slate-400 hover:text-slate-700 transition-colors p-1"
                title="Copy reference code"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {booking.rideOtp && (
            <>
              <div className="h-6 w-px bg-slate-200 hidden sm:block"></div>
              <div>
                <span className="text-[10px] uppercase font-bold text-amber-600 block mb-0.5">Ride Security OTP</span>
                <span className="font-mono font-black text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200 text-xs tracking-wider">
                  {booking.rideOtp}
                </span>
              </div>
            </>
          )}

          {Boolean(booking.isPetFriendly) && (
            <>
              <div className="h-6 w-px bg-slate-200 hidden sm:block"></div>
              <div>
                <span className="text-[10px] uppercase font-bold text-amber-700 block mb-0.5">Pet Friendly Cab</span>
                <span className="inline-flex items-center gap-1.5 font-black text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded border border-amber-300 text-xs">
                  🐾 {booking.petType || "Pet"} ({booking.petCount || 1})
                </span>
              </div>
            </>
          )}
        </div>

        {/* Quick Status Updater */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-600 whitespace-nowrap">Update Status:</span>
          <select
            value={booking.status || "PENDING_ALLOCATION"}
            onChange={(e) => handleStatusChange(e.target.value)}
            disabled={updatingStatus}
            className="text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 cursor-pointer disabled:opacity-50"
          >
            <option value="PENDING_ALLOCATION">PENDING ALLOCATION</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="ASSIGNED_TO_VENDOR">ASSIGNED TO VENDOR</option>
            <option value="ON_THE_WAY">ON THE WAY</option>
            <option value="IN_TRANSIT">IN TRANSIT</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>
      </div>

      {/* Lightbox Modal for Photo Proofs */}
      {previewProof && (
        <div 
          className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div 
            className="relative max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl p-4 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-white">
                <Camera className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm sm:text-base">{previewProof.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="p-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-auto flex items-center justify-center rounded-2xl bg-black/60 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewProof.url}
                alt={previewProof.title}
                className="max-h-[70vh] w-auto max-w-full object-contain rounded-xl shadow-lg"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              <span>Grab Rentals Driver Operational Audit Proof Document</span>
              <a
                href={previewProof.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-400 hover:underline flex items-center gap-1 font-semibold"
              >
                Open Full Resolution <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Driver Duty & Trip Closing Audit Sheet (Admin Review) */}
      {(String(booking.status || "").toUpperCase() === "COMPLETED" || booking.endKm != null || booking.tripCompletedAt != null) && (
        <div className="bg-white rounded-2xl border-2 border-emerald-500/30 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 flex items-center justify-center shrink-0">
                <FileCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                  Chauffeur Duty & Trip Closing Audit Sheet
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Verified Closed
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  Duty finalized by <strong>{booking.tripClosedBy || booking.assignedDriverName || booking.driverName || "Chauffeur"}</strong>
                  {booking.tripCompletedAt && ` on ${new Date(booking.tripCompletedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500">Invoice:</span>
              <span className="font-mono font-bold text-xs bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                {booking.invoiceNumber || `INV-${String(booking.bookingReference || booking.id).replace(/[^A-Za-z0-9]/g, "")}`}
              </span>
            </div>
          </div>

          {/* Odometer Telemetry Grid */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Gauge className="w-4 h-4 text-slate-500" />
              Vehicle Odometer & Distance Metrics
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Start Reading</span>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  {booking.startKm != null ? `${booking.startKm} KM` : "Recorded"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">End Reading</span>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  {booking.endKm != null ? `${booking.endKm} KM` : "Recorded"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Actual Traveled</span>
                <p className="text-sm font-black text-emerald-700 mt-0.5">
                  {booking.actualKm != null ? `${booking.actualKm} KM` : "Calculated"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Package Included</span>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  {booking.packageKm || booking.distanceKm || "250"} KM
                </p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 col-span-2 sm:col-span-1">
                <span className="text-[10px] text-amber-800 font-bold uppercase block">Extra Distance</span>
                <p className="text-sm font-black text-amber-950 mt-0.5">
                  {booking.extraKm ? `${booking.extraKm} KM` : "0 KM"}
                </p>
                {booking.extraKmCharge && Number(booking.extraKmCharge) > 0 && (
                  <span className="text-[10px] font-bold text-amber-800 block">
                    (+{formatINR(booking.extraKmCharge)})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Uploaded Proofs Gallery */}
          <div className="space-y-3 pt-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-slate-500" />
              Uploaded Chauffeur Proofs & Verification Photos
            </h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              
              {/* Start Odometer Photo Card */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Gauge className="w-4 h-4 text-sky-600" /> Start Odometer Photo
                  </span>
                  {(booking.startOdometerProofUrl || booking.startOdometerProof) ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-100 text-sky-800">
                      Uploaded
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400">
                      No Photo Attached
                    </span>
                  )}
                </div>

                {(booking.startOdometerProofUrl || booking.startOdometerProof) ? (
                  <div 
                    className="relative group rounded-xl overflow-hidden border border-slate-200 bg-black aspect-video cursor-pointer"
                    onClick={() => setPreviewProof({ url: booking.startOdometerProofUrl || booking.startOdometerProof, title: `Start Odometer Proof - Booking #${booking.bookingReference || booking.id}` })}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={booking.startOdometerProofUrl || booking.startOdometerProof}
                      alt="Start Odometer Reading"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white gap-1.5 text-xs font-bold">
                      <ZoomIn className="w-4 h-4" /> Click to Zoom
                    </div>
                  </div>
                ) : (
                  <div className="h-28 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 text-xs">
                    <Camera className="w-5 h-5 mb-1 text-slate-300" />
                    <span>No digital odometer photo attached</span>
                  </div>
                )}
              </div>

              {/* End Odometer Photo Card */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Gauge className="w-4 h-4 text-emerald-600" /> End Odometer Photo
                  </span>
                  {booking.endOdometerProofUrl ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                      Uploaded
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400">
                      No Photo Attached
                    </span>
                  )}
                </div>

                {booking.endOdometerProofUrl ? (
                  <div 
                    className="relative group rounded-xl overflow-hidden border border-slate-200 bg-black aspect-video cursor-pointer"
                    onClick={() => setPreviewProof({ url: booking.endOdometerProofUrl, title: `End Odometer Proof - Booking #${booking.bookingReference || booking.id}` })}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={booking.endOdometerProofUrl}
                      alt="End Odometer Reading"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white gap-1.5 text-xs font-bold">
                      <ZoomIn className="w-4 h-4" /> Click to Zoom
                    </div>
                  </div>
                ) : (
                  <div className="h-28 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 text-xs">
                    <Camera className="w-5 h-5 mb-1 text-slate-300" />
                    <span>No digital odometer photo attached</span>
                  </div>
                )}
              </div>

              {/* Payment Receipt / UPI Screenshot Card */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-blue-600" /> Payment Collection Proof
                  </span>
                  {booking.paymentProofUrl ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800">
                      Uploaded ({booking.paymentMethod || "UPI/Online"})
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                      {booking.paymentMethod || "Cash / Settled"}
                    </span>
                  )}
                </div>

                {booking.paymentUtrNumber && (
                  <div className="text-[11px] font-mono bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 flex items-center justify-between">
                    <span className="text-slate-500 font-sans font-semibold">UTR / Ref:</span>
                    <span className="font-bold text-slate-900">{booking.paymentUtrNumber}</span>
                  </div>
                )}

                {booking.paymentProofUrl ? (
                  <div 
                    className="relative group rounded-xl overflow-hidden border border-slate-200 bg-black aspect-video cursor-pointer"
                    onClick={() => setPreviewProof({ url: booking.paymentProofUrl, title: `Payment Receipt Proof - Booking #${booking.bookingReference || booking.id}` })}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={booking.paymentProofUrl}
                      alt="Payment Collection Proof"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white gap-1.5 text-xs font-bold">
                      <ZoomIn className="w-4 h-4" /> Click to Zoom
                    </div>
                  </div>
                ) : (
                  <div className="h-28 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 text-xs">
                    <Banknote className="w-5 h-5 mb-1 text-slate-300" />
                    <span>Paid in {booking.paymentMethod || "Cash"} or Settled directly</span>
                  </div>
                )}
              </div>

            </div>
          </div>

          {/* Itemized Extra Expenses Breakdown */}
          <div className="space-y-2 pt-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Chauffeur Extra Duty & Toll Expenses Breakdown
            </h4>
            
            <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 text-[11px] uppercase">
                  <tr>
                    <th className="py-2 px-3">Expense Item</th>
                    <th className="py-2 px-3 text-center">Duty Remarks</th>
                    <th className="py-2 px-3 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {booking.extraKm > 0 && (
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-800">
                        Extra Distance ({booking.extraKm} KM)
                      </td>
                      <td className="py-2 px-3 text-center text-slate-500">
                        @ ₹{booking.extraKmRate || 14}/km
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900">
                        {formatINR(booking.extraKmCharge || 0)}
                      </td>
                    </tr>
                  )}
                  {Number(booking.tollCharges) > 0 && (
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-800">FASTag Highway Tolls</td>
                      <td className="py-2 px-3 text-center text-slate-500">National/State Highway Plaza</td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900">{formatINR(booking.tollCharges)}</td>
                    </tr>
                  )}
                  {Number(booking.permitCharges) > 0 && (
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-800">State Entry Permit / Tax</td>
                      <td className="py-2 px-3 text-center text-slate-500">Interstate Border Tax</td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900">{formatINR(booking.permitCharges)}</td>
                    </tr>
                  )}
                  {Number(booking.parkingCharges) > 0 && (
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-800">Airport / Commercial Parking</td>
                      <td className="py-2 px-3 text-center text-slate-500">Actual Parking Fees</td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900">{formatINR(booking.parkingCharges)}</td>
                    </tr>
                  )}
                  {Number(booking.driverAllowanceCharges) > 0 && (
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-800">Driver Allowance / Night Batta</td>
                      <td className="py-2 px-3 text-center text-slate-500">Chauffeur Overnight Duty</td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900">{formatINR(booking.driverAllowanceCharges)}</td>
                    </tr>
                  )}
                  {Number(booking.otherCharges) > 0 && (
                    <tr>
                      <td className="py-2 px-3 font-semibold text-slate-800">Other Incidental Charges</td>
                      <td className="py-2 px-3 text-center text-slate-500">{booking.otherChargesNotes || "Miscellaneous expenses"}</td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900">{formatINR(booking.otherCharges)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Driver Closing Notes */}
          {booking.tripClosingNotes && (
            <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs space-y-1">
              <span className="text-[10px] font-bold uppercase text-amber-900 tracking-wider block">
                Chauffeur Closing Log & Remarks
              </span>
              <p className="text-slate-800 italic">&ldquo;{booking.tripClosingNotes}&rdquo;</p>
            </div>
          )}
        </div>
      )}

      {/* Main Dossier Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left 2 Columns: Route & Vehicle & Customer Details */}
        <div className="lg:col-span-2 space-y-6">

          {/* 1. Trip Route & Itinerary */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                  Trip Itinerary & Route Blueprint
                </h3>
              </div>
              <span className="text-xs font-bold bg-amber-50 text-amber-800 px-2.5 py-0.5 rounded-full border border-amber-200">
                {tripTypeLabel}
              </span>
            </div>

            {/* Visual Route */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base font-extrabold text-slate-900">
                <span>{booking.pickupCity || "Origin"}</span>
                {stopsList.length > 0 && (
                  stopsList.map((stop, sIdx) => (
                    <span key={sIdx} className="inline-flex items-center gap-1.5">
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-xs font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-md border border-amber-200">
                        Via: {stop.split(",")[0].trim()}
                      </span>
                    </span>
                  ))
                )}
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                <span>{booking.dropCity || "Destination"}</span>
              </div>

              {specParsed.distanceKm && (
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3 pt-1 border-t border-slate-200/60">
                  <span>Included / Estimated: <strong>{specParsed.distanceKm} km</strong></span>
                  {specParsed.duration && <span>Duration: <strong>{specParsed.duration}</strong></span>}
                  {specParsed.perKmRate && <span>Per-KM Tariff: <strong>₹{specParsed.perKmRate}/km</strong></span>}
                </div>
              )}
            </div>

            {/* Addresses Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Pickup Location & Landmark</span>
                <p className="font-bold text-slate-900 text-xs leading-relaxed">
                  {booking.pickupAddress || booking.pickupLocation || booking.pickupCity}
                </p>
                {booking.pickupPincode && (
                  <div className="text-[11px] font-mono font-semibold text-slate-600">
                    Pin Code: <span className="text-slate-900 font-bold">{booking.pickupPincode}</span>
                  </div>
                )}
                <div className="pt-2 flex items-center gap-2 text-slate-500 text-[11px]">
                  <Calendar className="w-3.5 h-3.5 text-amber-600" />
                  <span>{pickupDt.date} at {pickupDt.time || "Scheduled"}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  {booking.tripType === "ROUND_TRIP" ? "Destination" : "Drop Location & Destination"}
                </span>
                <p className="font-bold text-slate-900 text-xs leading-relaxed">
                  {booking.dropAddress || booking.dropLocation || booking.dropCity}
                </p>
                {booking.dropPincode && (
                  <div className="text-[11px] font-mono font-semibold text-slate-600">
                    Pin Code: <span className="text-slate-900 font-bold">{booking.dropPincode}</span>
                  </div>
                )}
                {returnDt ? (
                  <div className="pt-2 flex items-center gap-2 text-amber-700 text-[11px] font-semibold">
                    <Calendar className="w-3.5 h-3.5 text-amber-600" />
                    <span>Return: {returnDt.date} at {returnDt.time || "23:59"}</span>
                  </div>
                ) : (
                  <div className="pt-2 flex items-center gap-2 text-slate-500 text-[11px]">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Point-to-Point Direct Drop</span>
                  </div>
                )}
              </div>
            </div>

            {/* Intermediate Stops Detail if present */}
            {stopsList.length > 0 && (
              <div className="p-3.5 rounded-xl border border-amber-100 bg-amber-50/40 space-y-2">
                <span className="text-[10px] font-extrabold uppercase text-amber-800 tracking-wider block">
                  Designated Intermediate Stops ({stopsList.length})
                </span>
                <div className="space-y-1.5">
                  {stopsList.map((stop, sIdx) => (
                    <div key={sIdx} className="text-xs text-slate-800 flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {sIdx + 1}
                      </span>
                      <span className="font-medium">{stop}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Allocated Fleet Asset & Chauffeur */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Car className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                  Allocated Fleet Asset & Chauffeur
                </h3>
              </div>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${statusStyle.bg}`}>
                {statusStyle.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Vehicle Detail Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Requested Model & Class</span>
                    <h4 className="font-extrabold text-sm text-slate-900 mt-0.5">
                      {booking.vehicleDisplayName || booking.vehicleModel || specParsed.vehicleModel || booking.preferredVehicle || booking.vehicleCategory || "Commercial Fleet"}
                    </h4>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-200 px-1.5 py-0.5 rounded inline-block mt-1">
                      {booking.vehicleCategory || "HATCHBACK"} • {specParsed.fuelType || "Diesel / Petrol"}
                    </span>
                  </div>

                  {specParsed.vehicleImage && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={specParsed.vehicleImage}
                      alt="Booked Vehicle"
                      className="w-16 h-12 object-cover rounded-lg border border-slate-200 shadow-2xs shrink-0"
                    />
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Commercial Registration Plate</span>
                  <NumberPlate registrationNumber={booking.assignedVehicleNumber || booking.vehicleNumber} />
                </div>
              </div>

              {/* Chauffeur & Vendor Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Assigned Chauffeur</span>
                  <div className="font-extrabold text-sm text-slate-900 mt-0.5 flex items-center gap-2">
                    <User className="w-4 h-4 text-amber-600" />
                    <span>{booking.assignedDriverName || booking.driverName || "Pending Allocation"}</span>
                  </div>
                  {(booking.assignedDriverPhone || booking.driverPhone) ? (
                    <a
                      href={`tel:${booking.assignedDriverPhone || booking.driverPhone}`}
                      className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5 mt-1"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{booking.assignedDriverPhone || booking.driverPhone}</span>
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400 mt-0.5 block">Chauffeur will be assigned prior to dispatch</span>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Fleet Vendor Partner</span>
                  <p className="font-semibold text-slate-800 text-xs mt-0.5">
                    {booking.vendorBusinessName || booking.vendorName || "Grab Rentals In-House Operations"}
                  </p>
                  {booking.vendorPhone && (
                    <p className="text-[11px] text-slate-500 mt-0.5">{booking.vendorPhone}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Action Button */}
            <div className="pt-2 flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                icon={Car}
                onClick={openAllocateModal}
              >
                {booking.assignedVehicleNumber ? "Reassign Vehicle / Chauffeur" : "Allocate Vehicle & Chauffeur Now"}
              </Button>
            </div>
          </div>

          {/* 3. Customer & Passenger Dossier */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                  Customer & Passenger Details
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              {/* Name */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Name</span>
                <p className="font-black text-slate-900 text-sm">
                  {booking.passengerName || (booking.customerName && booking.customerName.toLowerCase() !== "customer" ? booking.customerName : null) || booking.passengerName || "Prabhakaran"}
                </p>
              </div>

              {/* Phone Number */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Phone Number</span>
                {booking.passengerPhone || booking.customerPhone ? (
                  <a href={`tel:${booking.passengerPhone || booking.customerPhone}`} className="font-black text-slate-900 text-sm hover:text-amber-600 flex items-center gap-1.5 transition-colors">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{booking.passengerPhone || booking.customerPhone}</span>
                  </a>
                ) : (
                  <p className="font-black text-slate-900 text-sm">—</p>
                )}
              </div>

              {/* Customer ID */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Customer ID</span>
                <p className="font-mono font-black text-slate-900 text-sm">
                  {booking.customerId ? String(booking.customerId).substring(0, 8) : (booking.id ? String(booking.id).substring(0, 8) : "Guest")}
                </p>
              </div>
            </div>

            {/* Special Instructions / Notes */}
            {specParsed.customerNotes && (
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/60 space-y-1 text-xs">
                <span className="text-[10px] font-extrabold uppercase text-amber-800 tracking-wider block">
                  Customer Special Instructions & Notes
                </span>
                <p className="text-slate-800 font-medium">{specParsed.customerNotes}</p>
              </div>
            )}
          </div>
        </div>

        {/* Right 1 Column: Financial & Settlement Ledger */}
        <div className="space-y-6">

          {/* Financial Settlement Breakdown */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                  Tariff & Settlement Ledger
                </h3>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                {booking.paymentStatus || "PAID"}
              </span>
            </div>

            {/* Itemized Table */}
            <div className="space-y-2 text-xs">
              {specParsed.baseFare != null && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Base Fare ({specParsed.distanceKm || "Standard"} km)</span>
                  <span className="font-semibold text-slate-800">{formatINR(specParsed.baseFare)}</span>
                </div>
              )}

              {specParsed.perKmRate != null && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Rate per Additional KM</span>
                  <span className="font-semibold text-slate-800">₹{specParsed.perKmRate}/km</span>
                </div>
              )}

              {specParsed.driverAllowance != null && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Driver Allowance {specParsed.driverAllowanceLabel ? `(${specParsed.driverAllowanceLabel})` : ""}</span>
                  <span className="font-semibold text-slate-800">{formatINR(specParsed.driverAllowance)}</span>
                </div>
              )}

              {specParsed.tollPrice != null && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">FASTag Toll & Taxes</span>
                  <span className="font-semibold text-slate-800">{formatINR(specParsed.tollPrice)}</span>
                </div>
              )}

              {/* Addons */}
              {specParsed.addons?.length > 0 && (
                specParsed.addons.map((add, aIdx) => (
                  <div key={aIdx} className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">{add.label}</span>
                    <span className="font-semibold text-slate-800">+{formatINR(add.fee)}</span>
                  </div>
                ))
              )}

              {Boolean(booking.isPetFriendly) && (
                <div className="flex justify-between py-1 border-b border-amber-100 text-amber-900 font-semibold bg-amber-50/70 px-2 rounded">
                  <span className="flex items-center gap-1">
                    🐾 <span>Pet Travel Surcharge ({booking.petType || "Pet"} × {booking.petCount || 1})</span>
                  </span>
                  <span className="font-bold">+{formatINR(booking.petCharge || 0)}</span>
                </div>
              )}

              {specParsed.couponInfo && (
                <div className="flex justify-between py-1 border-b border-emerald-100 text-emerald-700 font-semibold">
                  <span className="flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5" />
                    <span>{specParsed.couponInfo}</span>
                  </span>
                  <span>Discount Applied</span>
                </div>
              )}

              {specParsed.taxes != null && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">GST & Regulatory Cess {specParsed.taxLabel ? `(${specParsed.taxLabel})` : ""}</span>
                  <span className="font-semibold text-slate-800">{formatINR(specParsed.taxes)}</span>
                </div>
              )}

              <div className="flex justify-between py-2 border-b border-slate-200 text-sm font-black">
                <span className="text-slate-900">Gross Tariff</span>
                <span className="text-slate-900">{formatINR(fare)}</span>
              </div>

              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Advance Collected</span>
                <span className="text-emerald-700 font-bold">{formatINR(advance)}</span>
              </div>

              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Due on Boarding / Completion</span>
                <span className={`font-bold ${due > 0 ? "text-amber-700" : "text-slate-800"}`}>
                  {formatINR(due)}
                </span>
              </div>

              <div className="pt-2">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-900">
                    <span>Vendor Net Payout</span>
                    <span>{formatINR(vendorPayout)}</span>
                  </div>
                  {Boolean(booking.isPetFriendly) && (
                    <div className="flex justify-between text-[11px] text-amber-800 font-semibold">
                      <span>🐾 Includes Vendor Pet Surcharge</span>
                      <span>+{formatINR(booking.vendorPetPayout || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Platform Commission</span>
                    <span>{formatINR(platformMargin)}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-200/80">
                    Standard 70/30 platform revenue split applied
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Audit Trail & Governance */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3 text-xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                System Governance & Audit
              </h3>
            </div>

            <div className="space-y-2 text-slate-600">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-400">Created At</span>
                <span className="font-medium text-slate-800">
                  {booking.createdAt ? new Date(booking.createdAt).toLocaleString("en-IN") : "—"}
                </span>
              </div>

              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-400">Last Modified</span>
                <span className="font-medium text-slate-800">
                  {booking.updatedAt ? new Date(booking.updatedAt).toLocaleString("en-IN") : "—"}
                </span>
              </div>

              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-400">Internal Audit ID</span>
                <span className="font-mono text-[11px] text-slate-700">{booking.id || "N/A"}</span>
              </div>

              <div className="pt-2 text-[11px] text-slate-500 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Commercial Badged Fleet & Chauffeur Network</span>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* Fleet Allocation Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={`Allocate Commercial Fleet — Booking #${booking.bookingReference || booking.id}`}
          size="xl"
          footer={
            <div className="flex items-center justify-between w-full">
              <div className="text-xs text-slate-500">
                {selectedVehicle ? (
                  <span className="text-slate-700">
                    Selected: <strong className="text-slate-900">{selectedVehicle.model}</strong> ({selectedVehicle.registrationNumber})
                  </span>
                ) : (
                  "Select a vehicle to proceed with dispatch"
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submittingAllocation}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConfirmAllocation}
                  disabled={!selectedVehicle || submittingAllocation}
                  loading={submittingAllocation}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Confirm Allocation
                </Button>
              </div>
            </div>
          }
        >
          <div className="space-y-4 py-1">
            {/* Target Booking Summary */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Trip Route</span>
                <span className="font-extrabold text-slate-900 text-xs">
                  {booking.pickupCity} ➔ {booking.dropCity}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Scheduled Pickup</span>
                <span className="font-semibold text-slate-800 text-[11px]">
                  {pickupDt.date} at {pickupDt.time || "Scheduled"}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Requested Class</span>
                <span className="font-black text-amber-600 uppercase text-xs">
                  {booking.vehicleCategory || "Standard"}
                </span>
              </div>
            </div>

            {/* Vehicle Selection Header */}
            <div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVehicleTab("MATCHING")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      vehicleTab === "MATCHING"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Matching Class ({matchingVehicles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVehicleTab("ALL")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      vehicleTab === "ALL"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    All Available Fleet ({availableVehicles.length})
                  </button>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={vehicleSearch}
                    onChange={(e) => setVehicleSearch(e.target.value)}
                    placeholder="Search model, plate, vendor..."
                    className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                  />
                </div>
              </div>

              {loadingFleet ? (
                <div className="py-12 text-center">
                  <LoadingAnimation inline title="Querying available commercial fleet..." />
                </div>
              ) : displayedVehicles.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <Car className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <div className="font-bold text-slate-700 text-xs">No Available Vehicles Found</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {vehicleTab === "MATCHING"
                      ? `No available vehicles in "${bookingCategory}" category. Click "All Available Fleet" to view alternative vehicles.`
                      : "All vehicles are currently dispatched or offline."}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {displayedVehicles.map((v) => {
                    const isSelected =
                      selectedVehicle &&
                      (selectedVehicle.rawId || selectedVehicle.id) === (v.rawId || v.id);

                    return (
                      <div
                        key={v.id || v.rawId || v.registrationNumber}
                        onClick={() => setSelectedVehicle(v)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? "bg-blue-50/70 border-blue-500 shadow-xs ring-2 ring-blue-500/20"
                            : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-900">{v.model}</span>
                            <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                              {v.category || v.vehicleType || "Standard"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <NumberPlate registrationNumber={v.registrationNumber} />
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                            <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>{v.vendorName || "Grab In-House"}</span>
                            {v.seatingCapacity && (
                              <span className="text-slate-400">• {v.seatingCapacity} Seats</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                              isSelected
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                          </div>
                          <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                            Available
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chauffeur Assignment Options */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-xs text-slate-900">Chauffeur Assignment</div>
                  <div className="text-[11px] text-slate-500">
                    {assignChauffeurNow
                      ? "Assign an available licensed driver immediately."
                      : "Route booking to the Fleet Owner / Vendor to designate their chauffeur."}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignChauffeurNow(!assignChauffeurNow)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    assignChauffeurNow
                      ? "bg-blue-600 text-white"
                      : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {assignChauffeurNow ? "Designate Chauffeur" : "Auto-Route to Partner"}
                </button>
              </div>

              {assignChauffeurNow && (
                <div className="pt-2 border-t border-slate-200">
                  <div className="text-[11px] font-bold text-slate-700 mb-2">
                    Select Available Chauffeur ({availableDrivers.length})
                  </div>
                  {availableDrivers.length === 0 ? (
                    <div className="text-xs text-slate-500 italic py-2">
                      No drivers are marked AVAILABLE in the system. The booking will be routed to the vendor to assign driver.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[160px] overflow-y-auto pr-1">
                      {availableDrivers.map((d) => {
                        const isDSelected =
                          selectedDriver &&
                          (selectedDriver.rawId || selectedDriver.id) === (d.rawId || d.id);
                        return (
                          <div
                            key={d.id || d.rawId || d.phone}
                            onClick={() => setSelectedDriver(d)}
                            className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-center justify-between ${
                              isDSelected
                                ? "bg-blue-50 border-blue-500 ring-1 ring-blue-500 text-blue-900 font-bold"
                                : "bg-white border-slate-200 hover:bg-slate-50 text-slate-800"
                            }`}
                          >
                            <div>
                              <div className="font-bold">{d.name}</div>
                              <div className="text-[10px] text-slate-500">{d.phone} • {d.vendorName || "Partner"}</div>
                            </div>
                            {isDSelected && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
      {/* 3-Scenario Invoicing and Voucher Modal */}
      <ScenarioInvoiceModal
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
        booking={booking}
        onToast={setToast}
      />
      {/* Driver-Parity Trip Closing & Settlement Modal */}
      <TripClosingModal
        isOpen={isTripClosingModalOpen}
        onClose={() => setIsTripClosingModalOpen(false)}
        trip={booking}
        onSuccess={() => {
          loadBooking();
          setToast({
            type: "success",
            message: "Trip completed and settled successfully! Official tax invoice generated.",
          });
        }}
      />
    </div>
  );
}