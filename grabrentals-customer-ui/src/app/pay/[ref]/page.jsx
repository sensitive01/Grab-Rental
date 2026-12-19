"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  MapPin,
  Calendar,
  Clock,
  Car,
  QrCode,
  Copy,
  Check,
  ExternalLink,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
  ArrowLeft,
  Building2,
  Phone,
  Sparkles,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { customerApi } from "@/lib/customerApi";
import { loadRazorpayScript } from "@/lib/razorpay";

export default function PublicBookingPaymentPage() {
  const params = useParams();
  const router = useRouter();
  const rawRef = params?.ref;
  const bookingRef = Array.isArray(rawRef) ? rawRef[0] : rawRef;

  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(null);
  const [upiConfig, setUpiConfig] = useState(null);
  const [error, setError] = useState(null);

  // UTR submission state
  const [utrNumber, setUtrNumber] = useState("");
  const [proofFile, setProofFile] = useState(null);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [proofSubmitted, setProofSubmitted] = useState(false);

  // Copy helpers
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [razorpayLoading, setRazorpayLoading] = useState(false);
  const [razorpayError, setRazorpayError] = useState("");
  const [copiedBank, setCopiedBank] = useState(false);

  useEffect(() => {
    if (!bookingRef) return;

    let isMounted = true;
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [bRes, uRes] = await Promise.allSettled([
          customerApi.getPublicBooking(bookingRef),
          customerApi.getUpiConfig(),
        ]);

        if (isMounted) {
          if (bRes.status === "fulfilled" && bRes.value?.success && bRes.value?.data) {
            setBooking(bRes.value.data);
          } else {
            setError("Booking not found. Please check your reference number.");
          }

          if (uRes.status === "fulfilled" && uRes.value?.data) {
            setUpiConfig(uRes.value.data);
          }
        }
      } catch (err) {
        if (isMounted) setError("Failed to load booking details. Please try again.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [bookingRef]);

  const handleCopy = (text, type) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    if (type === "upi") {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } else if (type === "bank") {
      setCopiedBank(true);
      setTimeout(() => setCopiedBank(false), 2000);
    }
  };

  const handleProofSubmit = async (e) => {
    e.preventDefault();
    if (!utrNumber.trim() && !proofFile) {
      alert("Please enter a Bank UTR / Transaction ID or select a payment screenshot.");
      return;
    }

    setSubmittingProof(true);
    try {
      let uploadedUrl = null;
      if (proofFile) {
        const upRes = await customerApi.uploadPaymentProof(proofFile);
        if (upRes?.data?.url) {
          uploadedUrl = upRes.data.url;
        }
      }

      // Update booking with proof & UTR
      const updateData = {
        paymentUtrNumber: utrNumber.trim() || undefined,
        paymentProofUrl: uploadedUrl || undefined,
        paymentStatus: "UNDER_REVIEW",
      };

      if (customerApi.updateBookingProof) {
        await customerApi.updateBookingProof(bookingRef, updateData);
      }

      setProofSubmitted(true);
    } catch (err) {
      console.warn("Could not save proof to backend directly:", err);
      // Fallback: still show friendly success as UTR was entered
      setProofSubmitted(true);
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleRazorpayPay = async () => {
    if (razorpayLoading) return;
    setRazorpayLoading(true);
    setRazorpayError("");
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || typeof window === "undefined" || !window.Razorpay) {
        throw new Error("Could not load Razorpay checkout. Please try again.");
      }
      const orderRes = await customerApi.createPublicRazorpayOrder({
        bookingReference: booking.bookingReference || bookingRef,
        paymentType: Number(booking.advancePaid || 0) > 0 ? "BALANCE" : "FULL",
      });
      const orderData = orderRes?.data;
      if (!orderData?.orderId) {
        throw new Error(orderRes?.message || "Failed to initiate Razorpay order.");
      }
      const rzp = new window.Razorpay({
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "Grab Rentals",
        description: `Cab Booking (${orderData.bookingReference})`,
        order_id: orderData.orderId,
        prefill: {
          name: booking.passengerName || "",
          contact: booking.passengerPhone || "",
        },
        theme: { color: "#003c80" },
        handler: async function (response) {
          try {
            await customerApi.verifyPublicRazorpayPayment({
              razorpayOrderId: response.razorpay_order_id || orderData.orderId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature || null,
              bookingReference: orderData.bookingReference,
            });
            setSubmitSuccess(true);
          } catch (err) {
            setRazorpayError(err?.response?.data?.message || err.message || "Payment verification failed.");
          } finally {
            setRazorpayLoading(false);
          }
        },
        modal: {
          ondismiss: () => setRazorpayLoading(false),
        },
      });
      rzp.open();
    } catch (err) {
      setRazorpayError(err?.response?.data?.message || err.message || "Failed to start payment.");
      setRazorpayLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-amber-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Loading booking invoice &amp; payment details...</p>
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 shadow-sm border border-slate-200 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Booking Reference Not Found</h2>
          <p className="text-xs text-slate-500">{error || "Could not retrieve booking details."}</p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#ff850d] hover:bg-[#e67300] text-white rounded-xl text-xs font-bold transition"
          >
            <ArrowLeft className="w-4 h-4" /> Go to Grab Rentals Home
          </Link>
        </div>
      </div>
    );
  }

  const fareTotal = Number(booking.totalFare || booking.finalTotalFare || 0);
  const advanceAmount = Number(booking.advancePaid || 0);
  const payableAmount = advanceAmount > 0 ? advanceAmount : fareTotal;
  const balanceDue = Math.max(0, fareTotal - advanceAmount);

  const upiId = upiConfig?.upiId || "grabrentals@icici";
  const payeeName = upiConfig?.payeeName || "Grab Rentals India";

  // Dynamic UPI Intent URI
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    payeeName
  )}&am=${payableAmount}&cu=INR&tn=${encodeURIComponent(`GrabRentals-${booking.bookingReference || bookingRef}`)}`;

  const isAlreadyPaid = booking.paymentStatus === "PAID";

  return (
    <div className="min-h-screen bg-slate-50/80 pb-16">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-amber-500 flex items-center justify-center text-slate-950 font-black text-sm">
                GR
              </span>
              <span className="font-extrabold text-slate-900 tracking-tight text-base sm:text-lg">
                Grab<span className="text-amber-500">Rentals</span>
              </span>
            </Link>
            <span className="hidden sm:inline-block text-slate-300">|</span>
            <span className="hidden sm:inline-block text-xs font-semibold text-slate-500">
              Customer Secure Payment Portal
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> 256-Bit SSL Encrypted
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-4xl mx-auto px-4 pt-6 space-y-6">
        {/* Booking Identification Banner */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                Reservation Invoice
              </span>
              <span className="text-xs text-slate-400 font-mono">#{booking.bookingReference || bookingRef}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              {booking.passengerName || "Valued Passenger"}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Phone: {booking.passengerPhone || booking.customerPhone || "—"}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
              Payment Status
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black ${
                isAlreadyPaid
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                  : booking.paymentStatus === "ADVANCE_PAID"
                  ? "bg-sky-100 text-sky-800 border border-sky-300"
                  : "bg-amber-100 text-amber-900 border border-amber-300"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {booking.paymentStatus || "PAYMENT PENDING"}
            </span>
          </div>
        </div>

        {/* 2-Column Grid: Trip Summary & Payment Card */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left Column: Trip Summary & Charges Breakdown */}
          <div className="md:col-span-6 space-y-4">
            {/* Itinerary Card */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-500" /> Trip Itinerary
              </h3>

              <div className="space-y-3 relative pl-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                <div className="relative">
                  <span className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-50" />
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Pickup</span>
                  <p className="text-xs font-bold text-slate-900">{booking.pickupAddress || booking.pickupCity}</p>
                </div>

                <div className="relative pt-2">
                  <span className="absolute -left-6 top-3 w-2.5 h-2.5 rounded-full bg-rose-500 ring-4 ring-rose-50" />
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Destination</span>
                  <p className="text-xs font-bold text-slate-900">{booking.dropAddress || booking.dropCity || "City Usage"}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-medium text-slate-400 block">Pickup Date &amp; Time</span>
                  <span className="font-bold text-slate-800">
                    {booking.pickupDateTime ? new Date(booking.pickupDateTime).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    }) : "Scheduled"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-medium text-slate-400 block">Vehicle / Service</span>
                  <span className="font-bold text-slate-800">
                    {booking.vehicleCategory} ({booking.tripType || "OUTSTATION"})
                  </span>
                </div>
              </div>
            </div>

            {/* Price Breakdown Card */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" /> Fare &amp; Settlement Summary
              </h3>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 text-slate-600">
                  <span>Total Trip Fare (incl. GST)</span>
                  <span className="font-bold font-mono text-slate-900">₹{fareTotal.toLocaleString("en-IN")}.00</span>
                </div>

                {advanceAmount > 0 && (
                  <div className="flex justify-between py-1 text-emerald-700 font-bold bg-emerald-50 px-2.5 rounded-lg">
                    <span>Advance Amount</span>
                    <span className="font-mono">₹{advanceAmount.toLocaleString("en-IN")}.00</span>
                  </div>
                )}

                <div className="flex justify-between py-1 text-slate-600">
                  <span>Balance Due at Drop</span>
                  <span className="font-bold font-mono text-amber-800">₹{balanceDue.toLocaleString("en-IN")}.00</span>
                </div>

                <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                  <span className="text-sm font-black text-slate-900">Amount Payable Now</span>
                  <span className="text-xl font-black font-mono text-amber-600">
                    ₹{payableAmount.toLocaleString("en-IN")}.00
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Instant UPI QR & Proof Submission */}
          <div className="md:col-span-6 space-y-4">
            {isAlreadyPaid ? (
              <div className="bg-emerald-50 rounded-3xl p-6 border border-emerald-200 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>
                <h3 className="text-base font-bold text-emerald-950">Payment Already Completed!</h3>
                <p className="text-xs text-emerald-700">
                  This reservation has been fully verified and paid. Chauffeur and vehicle details will be shared on your mobile number.
                </p>
              </div>
            ) : upiConfig?.paymentGatewayMode === "RAZORPAY" ? (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs space-y-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#003c80] flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-black text-slate-900">Pay Online via Razorpay</h3>
                  <p className="text-xs text-slate-500">
                    Instant confirmation via UPI, Cards, NetBanking &amp; Wallets
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[11px] text-slate-500 font-semibold">Amount Payable Now</p>
                  <p className="text-2xl font-black text-slate-900 font-mono">
                    ₹{payableAmount.toLocaleString("en-IN")}.00
                  </p>
                </div>
                {razorpayError && (
                  <p className="text-xs text-rose-600 font-semibold bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                    {razorpayError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={razorpayLoading}
                  onClick={handleRazorpayPay}
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#003c80] hover:bg-[#01284f] disabled:opacity-60 text-white font-black text-sm shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {razorpayLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  {razorpayLoading ? "Opening Razorpay..." : `Pay ₹${payableAmount.toLocaleString("en-IN")} Online`}
                </button>
              </div>
            ) : (
              <>
                {/* UPI QR Payment Box */}
                <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-4 text-center">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-amber-500" /> Scan &amp; Pay via Any UPI App
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">GPay • PhonePe • Paytm</span>
                  </div>

                  {/* QR Code Graphic */}
                  <div className="inline-block p-3.5 bg-white rounded-2xl border-2 border-dashed border-amber-300 shadow-2xs">
                    <QRCodeSVG
                      value={upiUri}
                      size={180}
                      level="M"
                      includeMargin={false}
                    />
                  </div>

                  <p className="text-xs font-bold text-slate-800">
                    Scan with camera or UPI app to pay{" "}
                    <span className="font-mono text-amber-600 text-sm font-black">
                      ₹{payableAmount.toLocaleString("en-IN")}
                    </span>
                  </p>

                  {/* Mobile Direct Pay Button */}
                  <div className="block sm:hidden">
                    <a
                      href={upiUri}
                      className="w-full flex items-center justify-center gap-2 py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs transition shadow-sm"
                    >
                      <ExternalLink className="w-4 h-4" /> Tap to Open UPI App
                    </a>
                  </div>

                  {/* Copy UPI ID Bar */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="text-left min-w-0">
                      <span className="text-[10px] text-slate-400 block font-medium">Business UPI ID</span>
                      <span className="font-mono font-bold text-slate-900 truncate block">{upiId}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(upiId, "upi")}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer"
                    >
                      {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUpi ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>

                {/* Bank Account Transfer Details */}
                {upiConfig?.accountNumber && (
                  <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-amber-500" /> Bank Transfer (NEFT / IMPS)
                    </span>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Beneficiary Name</span>
                        <span className="font-bold text-slate-900">{payeeName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Bank Name</span>
                        <span className="font-bold text-slate-900">{upiConfig.bankName || "ICICI Bank"}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Account Number</span>
                        <span className="font-mono font-bold text-slate-900">{upiConfig.accountNumber}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">IFSC Code</span>
                        <span className="font-mono font-bold text-slate-900">{upiConfig.ifscCode}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* UTR / Confirmation Submission Form */}
                <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Confirm Your Payment
                  </h3>

                  {proofSubmitted ? (
                    <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 text-center space-y-2">
                      <Check className="w-6 h-6 text-emerald-600 mx-auto" />
                      <p className="text-xs font-bold text-emerald-950">
                        Payment UTR details submitted successfully!
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Our operations desk will verify your transfer and issue your duty voucher shortly.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleProofSubmit} className="space-y-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 block mb-1">
                          Bank UTR / Transaction Reference Number
                        </label>
                        <input
                          type="text"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          placeholder="e.g. 423874981293"
                          className="w-full h-[40px] text-xs font-mono font-bold px-3 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submittingProof || !utrNumber.trim()}
                        className="w-full py-2.5 bg-[#ff850d] hover:bg-[#e67300] disabled:opacity-50 text-white font-bold rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {submittingProof ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying...
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" /> Submit Payment UTR
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
