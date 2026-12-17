"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { ChevronRight, Eye, Loader2, Navigation, XCircle } from "lucide-react";
import Breadcrumbs from "@/components/layout/Breadcrumbs";
import StatusBadge from "@/components/ui/StatusBadge";
import NumberPlate from "@/components/ui/NumberPlate";
import DataTable from "@/components/ui/DataTable";
import ConfirmationModal from "@/components/ui/ConfirmationModal";
import StartRideModal from "@/components/trips/StartRideModal";
import Toast from "@/components/ui/Toast";
import { vendorApi } from "@/lib/vendorApi";

export default function AssignedBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [startingTrip, setStartingTrip] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const isReadyToStartTrip = (b) => {
    const rawSt = String(b?.rawStatus || b?.status || "").toUpperCase();
    const hasVehicle = Boolean(
      b?.vehicleNumber &&
      b.vehicleNumber !== "Unassigned" &&
      b.vehicleNumber !== "Assigned" &&
      b.vehicleNumber !== "Assigned by Fleet"
    );
    const hasDriver = Boolean(b?.driverName && b.driverName !== "Pending");
    return (
      (rawSt === "CONFIRMED" || rawSt === "ASSIGNED" || rawSt === "ASSIGNED_TO_VENDOR") &&
      hasVehicle &&
      hasDriver
    );
  };

  const fetchBookings = async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      const res = await vendorApi.getBookings();
      setBookings(res || []);
    } catch (err) {
      console.error("Failed to fetch assigned bookings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    vendorApi.getBookings()
      .then((res) => {
        if (active) setBookings(res || []);
      })
      .catch((err) => console.error("Failed to fetch assigned bookings:", err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmCancel = async () => {
    const trimmedReason = cancelReason.trim();
    if (!cancelTarget || !trimmedReason) return;
    setCancelling(true);
    try {
      await vendorApi.declineBooking(cancelTarget.rawId || cancelTarget.id, trimmedReason);
      setToastMessage(
        `Cancelled #${cancelTarget.bookingReference || cancelTarget.id}. Booking has been re-broadcast to other vendors.`
      );
      await fetchBookings();
    } catch (err) {
      console.error("Failed to cancel booking:", err);
      setToastMessage(err?.response?.data?.message || "Failed to cancel booking.");
    } finally {
      setCancelling(false);
      setCancelTarget(null);
      setCancelReason("");
    }
  };

  const assignedTrips = useMemo(() => {
    return bookings.filter(
      b => (b.status || "").toLowerCase() === "assigned" || (b.status || "").toLowerCase() === "confirmed"
    );
  }, [bookings]);

  const columns = useMemo(() => [
    {
      key: "id",
      label: "Booking ID",
      sortable: true,
      render: (b) => (
        <Link 
          href={`/vendor/bookings/${b.id}`}
          className="text-amber-600 hover:text-amber-700 font-mono font-bold"
        >
          #{b.bookingReference || b.id}
        </Link>
      )
    },
    {
      key: "customer.name",
      label: "Customer",
      sortable: true,
      className: "font-semibold text-slate-900"
    },
    {
      key: "vehicleNumber",
      label: "Allocated Vehicle",
      sortable: true,
      render: (b) => <NumberPlate number={b.vehicleNumber} />
    },
    {
      key: "driverName",
      label: "Assigned Chauffeur",
      sortable: true,
      render: (b) => (
        <div>
          <p className="font-bold text-slate-800">{b.driverName}</p>
          <p className="text-[11px] text-slate-400">{b.driverPhone}</p>
        </div>
      )
    },
    {
      key: "pickupDate",
      label: "Pickup Date",
      sortable: true,
      className: "font-semibold text-slate-800"
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (b) => <StatusBadge status={b.status} />
    },
    {
      key: "actions",
      label: "Action",
      align: "center",
      render: (b) => (
        <div className="inline-flex items-center gap-1.5">
          {isReadyToStartTrip(b) && (
            <button
              type="button"
              onClick={() => setStartingTrip(b)}
              className="px-2.5 py-1 rounded-lg text-xs font-black text-white bg-emerald-600 hover:bg-emerald-500 transition-colors inline-flex items-center gap-1 cursor-pointer shadow-xs"
              title="Start Trip (Send & Verify Customer OTP)"
            >
              <Navigation className="w-3.5 h-3.5 fill-white" /> Start Trip
            </button>
          )}
          <Link
            href={`/vendor/bookings/${b.id}`}
            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors inline-block"
            title="View Booking Details"
          >
            <Eye className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={() => {
              setCancelReason("");
              setCancelTarget(b);
            }}
            className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 transition-colors inline-flex items-center gap-1 cursor-pointer"
            title="Cancel Assigned Booking"
          >
            <XCircle className="w-3.5 h-3.5" /> Cancel
          </button>
        </div>
      )
    }
  ], []);

  const renderMobileCard = (b) => (
    <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-mono font-bold text-amber-600">#{b.bookingReference || b.id}</span>
        <StatusBadge status={b.status} />
      </div>
      <div className="text-xs space-y-1">
        <p className="font-bold text-slate-900">{b.customer?.name}</p>
        <p className="text-slate-500">{b.pickupDate}</p>
        <div className="pt-2 flex items-center justify-between">
          <NumberPlate number={b.vehicleNumber} />
          <span className="text-slate-600 font-medium">{b.driverName}</span>
        </div>
      </div>
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {isReadyToStartTrip(b) && (
            <button
              type="button"
              onClick={() => setStartingTrip(b)}
              className="px-2.5 py-1 rounded-lg text-xs font-black text-white bg-emerald-600 hover:bg-emerald-500 transition-colors inline-flex items-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5 fill-white" /> Start Trip
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCancelReason("");
              setCancelTarget(b);
            }}
            className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 transition-colors inline-flex items-center gap-1"
          >
            <XCircle className="w-3.5 h-3.5" /> Cancel Trip
          </button>
        </div>
        <Link
          href={`/vendor/bookings/${b.id}`}
          className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1"
        >
          View Full Details <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      
      {/* Header & Breadcrumbs */}
      <div className="space-y-1">
        <Breadcrumbs
          items={[
            { label: "Bookings", href: "/vendor/bookings" },
            { label: "Assigned Trips" }
          ]}
        />
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
          Assigned & Confirmed Trips
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
            {assignedTrips.length} Ready
          </span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Bookings that have been accepted with vehicle and chauffeur locked for customer pickup.
        </p>
      </div>

      <DataTable
        columns={columns}
        data={assignedTrips}
        loading={loading}
        keyField="id"
        defaultPageSize={10}
        pageSizeOptions={[5, 10, 20]}
        searchPlaceholder="Search assigned trips..."
        searchKeys={["id", "bookingReference", "customer.name", "vehicleNumber", "driverName"]}
        exportFileName="GrabRentals_Assigned_Trips"
        emptyTitle="No Assigned Trips"
        emptyDescription="There are currently no bookings in assigned or confirmed status."
        renderMobileCard={renderMobileCard}
      />

      <ConfirmationModal
        isOpen={!!cancelTarget}
        onClose={() => {
          if (!cancelling) {
            setCancelTarget(null);
            setCancelReason("");
          }
        }}
        onConfirm={handleConfirmCancel}
        confirmDisabled={cancelling || !cancelReason.trim()}
        title="Cancel Assigned Booking?"
        message={`Cancelling #${cancelTarget?.bookingReference || cancelTarget?.id} will release your vehicle & driver and re-open this trip for all other eligible vendors.`}
        confirmText={cancelling ? "Cancelling..." : "Confirm Cancel"}
        type="danger"
      >
        <div className="bg-rose-50/60 p-3.5 rounded-xl border border-rose-200/80 space-y-2.5 text-left">
          <label className="block text-xs font-bold text-slate-800">
            Cancellation Reason <span className="text-rose-600">*</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {[
              "Vehicle breakdown / maintenance",
              "Driver unavailable / emergency",
              "Schedule conflict",
              "Unable to reach pickup on time",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCancelReason(preset)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  cancelReason === preset
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-white text-slate-600 border-slate-200 hover:border-rose-300"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Explain why you are cancelling (shown to Admin)..."
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-900"
          />
        </div>
      </ConfirmationModal>

      {startingTrip && (
        <StartRideModal
          isOpen={!!startingTrip}
          onClose={() => setStartingTrip(null)}
          trip={startingTrip}
          onRideStarted={() => {
            setStartingTrip(null);
            setToastMessage(`Trip #${startingTrip.bookingReference || startingTrip.id} started!`);
            fetchBookings(false);
          }}
        />
      )}

      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}

    </div>
  );
}
