"use client";

import { useState } from "react";
import {
  Printer,
  Download,
  Send,
  CheckCircle2,
  Car,
  User as UserIcon,
  Phone,
  MapPin,
  Calendar,
  Clock,
  ShieldCheck,
  FileText,
  X,
  Loader2,
} from "lucide-react";
import { operationsApi } from "@/lib/operationsApi";
import { SCENARIO_2_ENABLED } from "@/lib/utils";

function extractBookingAddons(booking) {
  if (!booking) return [];
  if (Array.isArray(booking.addons) && booking.addons.length > 0) {
    return booking.addons;
  }
  const list = [];
  const spec = `${booking.specialInstructions || ""} ${booking.notes || ""}`;

  // 1. Language Chauffeur
  if (/language chauffeur|language/i.test(spec)) {
    const m = spec.match(/Language Chauffeur\s*(?:\(([^)]+)\))?\s*(?:\([?₹]?(\d+)\))?/i);
    let lang = "English";
    let fee = 199;
    if (m) {
      if (m[1] && isNaN(Number(m[1]))) lang = m[1].trim();
      if (m[2]) fee = Number(m[2]);
      else if (m[1] && !isNaN(Number(m[1]))) fee = Number(m[1]);
    }
    list.push({
      id: "language_chauffeur",
      name: `Language Chauffeur (${lang})`,
      description: `Dedicated ${lang}-fluent professional chauffeur`,
      sacCode: "9966",
      packageQty: "1 Duty",
      price: fee,
      emoji: "🗣️",
    });
  }

  // 2. Luggage / Rooftop Carrier
  if (/luggage\s*\/\s*rooftop carrier|luggage carrier|roof\s*top carrier/i.test(spec)) {
    const m = spec.match(/(?:Luggage\s*\/\s*Rooftop Carrier|Luggage Carrier Added|Luggage Carrier|Roof\s*top Carrier)[^?₹)]*\(?[?₹]?(\d+)\)?/i);
    let fee = 249;
    if (m && m[1]) fee = Number(m[1]);
    list.push({
      id: "luggage_carrier",
      name: "Luggage / Rooftop Carrier",
      description: "Secure rooftop luggage rack & weatherproof tarpaulin",
      sacCode: "9966",
      packageQty: "1 Vehicle",
      price: fee,
      emoji: "🧳",
    });
  }

  // 3. Guaranteed Car < 3 Years
  if (/guaranteed car < 3 years|car < 3 years|vehicle < 3 years|new car guarantee|less than 3 years/i.test(spec)) {
    const m = spec.match(/(?:Guaranteed Car < 3 Years|Car < 3 Years|Less than 3 years)[^?₹)]*\(?[?₹]?(\d+)\)?/i);
    let fee = 299;
    if (m && m[1]) fee = Number(m[1]);
    list.push({
      id: "new_car_guarantee",
      name: "Guaranteed Car < 3 Years Old",
      description: "Pristine, late-model vehicle (model year 2023 or newer)",
      sacCode: "9966",
      packageQty: "1 Vehicle",
      price: fee,
      emoji: "✨",
    });
  }

  // 3b. Diesel Vehicle
  if (/diesel vehicle/i.test(spec)) {
    const m = spec.match(/Diesel Vehicle[^?₹)]*\(?[?₹]?(\d+)\)?/i);
    let fee = 249;
    if (m && m[1]) fee = Number(m[1]);
    list.push({
      id: "diesel_vehicle",
      name: "Diesel Vehicle",
      description: "Guaranteed diesel vehicle upgrade",
      sacCode: "9966",
      packageQty: "1 Vehicle",
      price: fee,
      emoji: "⛽",
    });
  }

  // 4. FASTag Highway Tolls
  if (/fastag tolls|fastag pass|expressway fastag|expressway toll/i.test(spec) || Number(booking.tollCharges) > 0) {
    const m = spec.match(/(?:FASTag Tolls|Expressway FASTag Pass|Expressway FASTag|Highway FASTag)[^?₹)]*\(?[?₹]?(\d+)\)?/i);
    let fee = Number(booking.tollCharges) || 350;
    if (m && m[1]) fee = Number(m[1]);
    list.push({
      id: "fastag_pass",
      name: "FASTag Highway Tolls",
      description: "Prepaid electronic highway toll plaza pass",
      sacCode: "9966",
      packageQty: "1 Trip",
      price: fee,
      emoji: "🛣️",
    });
  }

  // 5. State Permit / Entry Tax
  if (/state permit|entry tax|border tax/i.test(spec) || Number(booking.permitCharges) > 0) {
    const m = spec.match(/(?:State Permit \/ Entry Tax|State Permit|Border Entry Tax)[^?₹)]*\(?[?₹]?(\d+)\)?/i);
    let fee = Number(booking.permitCharges) || 500;
    if (m && m[1]) fee = Number(m[1]);
    list.push({
      id: "state_permit",
      name: "State Permit / Entry Tax",
      description: "Inter-state border commercial entry tax & permit",
      sacCode: "9966",
      packageQty: "1 Permit",
      price: fee,
      emoji: "📋",
    });
  }

  // 6. Parking Charges
  if (/parking charges|parking fees/i.test(spec) || Number(booking.parkingCharges) > 0) {
    const m = spec.match(/Parking Charges[^?₹)]*\(?[?₹]?(\d+)\)?/i);
    let fee = Number(booking.parkingCharges) || 100;
    if (m && m[1]) fee = Number(m[1]);
    list.push({
      id: "parking_charges",
      name: "Parking Charges Allowance",
      description: "Airport, railway & local parking fees",
      sacCode: "9966",
      packageQty: "Actuals",
      price: fee,
      emoji: "🅿️",
    });
  }

  // 7. Driver Allowance (Bata)
  if (/driver allowance|driver bata/i.test(spec) || Number(booking.driverAllowanceCharges) > 0) {
    const m = spec.match(/(?:Driver Allowance|Driver Bata)[^?₹)]*\(?[?₹]?(\d+)\)?/i);
    let fee = Number(booking.driverAllowanceCharges) || 400;
    if (m && m[1]) fee = Number(m[1]);
    list.push({
      id: "driver_allowance",
      name: "Driver Allowance (Bata)",
      description: "Additional driver day/night allowance",
      sacCode: "9966",
      packageQty: "1 Duty",
      price: fee,
      emoji: "👨‍✈️",
    });
  }

  // 8. Pet Friendly Accommodation
  const isPet = Boolean(booking.isPetFriendly) || /pet friendly cab|pet fee/i.test(spec) || Number(booking.petCharge) > 0;
  if (isPet) {
    const pType = booking.petType || "Pet";
    const pCount = booking.petCount || 1;
    let pCharge = Number(booking.petCharge || 0);
    if (!pCharge) {
      const m = spec.match(/Pet Friendly Cab[^?₹)]*Fee:\s*[?₹]?(\d+)/i);
      if (m && m[1]) pCharge = Number(m[1]);
      else pCharge = 500;
    }
    list.push({
      id: "pet_friendly",
      name: `Pet Friendly Cab (${pType} × ${pCount})`,
      description: "Cabin seat protector & pet sanitization package",
      sacCode: "9966",
      packageQty: "1 Surcharge",
      price: pCharge,
      emoji: "🐾",
    });
  }

  // 9. Other Extras / Custom Accommodations
  if (/other extras/i.test(spec) || Number(booking.otherCharges) > 0) {
    const m = spec.match(/Other Extras(?::\s*([^()]+))?\s*\(?[?₹]?(\d+)\)?/i);
    let note = "";
    let fee = Number(booking.otherCharges) || 250;
    if (m) {
      if (m[1]) note = m[1].trim();
      if (m[2]) fee = Number(m[2]);
    }
    list.push({
      id: "other_extras",
      name: note ? `Other Extras (${note})` : "Other Extras",
      description: note || "Custom extra charges or special accommodations",
      sacCode: "9966",
      packageQty: "1 Unit",
      price: fee,
      emoji: "➕",
    });
  }

  return list;
}

function getRentalDurationDays(booking) {
  if (!booking) return 1;
  if (booking.rentalDays && Number(booking.rentalDays) > 0) {
    return Number(booking.rentalDays);
  }
  const text = `${booking.specialInstructions || ""} ${booking.dropAddress || ""} ${booking.notes || ""}`;
  const m = text.match(/Rental Days:\s*(\d+)/i) || text.match(/\((\d+)\s*Days?\)/i);
  if (m && m[1]) {
    const parsed = Number(m[1]);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  if (booking.returnDateTime && booking.pickupDateTime) {
    try {
      const diff = new Date(booking.returnDateTime).getTime() - new Date(booking.pickupDateTime).getTime();
      const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
      if (days > 0) return days;
    } catch {}
  }
  return 1;
}

export function ScenarioInvoiceModal({ isOpen, onClose, booking, onToast }) {
  const hasVehicleAllocated = Boolean(
    booking?.assignedVehicleNumber ||
    booking?.vehicleNumber ||
    booking?.assignedVehicle
  );

  const isScenario2Unlocked =
    SCENARIO_2_ENABLED &&
    Boolean(
      booking?.status === "CONFIRMED" ||
        booking?.status === "ON_THE_WAY" ||
        booking?.status === "IN_TRANSIT" ||
        booking?.status === "COMPLETED" ||
        hasVehicleAllocated
    );

  const isScenario3Unlocked = Boolean(booking?.status === "COMPLETED");

  const maxAllowedScenario = isScenario3Unlocked ? 3 : isScenario2Unlocked ? 2 : 1;

  const [selectedScenario, setSelectedScenario] = useState(null);
  const [prevBookingId, setPrevBookingId] = useState(null);
  const [sendingScenario, setSendingScenario] = useState(false);
  const [printing, setPrinting] = useState(false);

  const currentBookingId = booking?.rawId || booking?.id;
  if (currentBookingId !== prevBookingId) {
    setPrevBookingId(currentBookingId);
    setSelectedScenario(null);
  }

  const activeScenario = selectedScenario !== null ? Math.min(selectedScenario, maxAllowedScenario) : maxAllowedScenario;
  const effectiveScenario = activeScenario;

  if (!isOpen || !booking) return null;

  const bRef = booking?.bookingReference || booking?.id || "GRB1025";
  const invNumber = booking?.invoiceNumber || `INV-${String(bRef).replace(/[^A-Za-z0-9]/g, "")}`;
  const customerName = booking?.passengerName || booking?.customerName || "Valued Passenger";
  const customerPhone = booking?.passengerPhone || booking?.customerPhone || "+91 Contact on File";
  const pickupCity = booking?.pickupCity || "Origin";
  const dropCity = booking?.dropCity || "Destination";
  const tripType = (booking?.tripType || "ONE_WAY").replace(/_/g, " ");

  const isFinalScenario = effectiveScenario === 3;
  const customerAddons = extractBookingAddons(booking);
  const addonsTotal = customerAddons.reduce((sum, a) => sum + Number(a.price || 0), 0);

  // Trip Closing Extras
  const extraKm = Number(booking?.extraKm || 0);
  const extraKmRate = Number(booking?.extraKmRate || 14);
  const extraKmCharge = Number(booking?.extraKmCharge || (extraKm * extraKmRate));
  const tollCharges = Number(booking?.tollCharges || 0);
  const permitCharges = Number(booking?.permitCharges || 0);
  const parkingCharges = Number(booking?.parkingCharges || 0);
  const driverAllowanceCharges = Number(booking?.driverAllowanceCharges || 0);
  const otherCharges = Number(booking?.otherCharges || 0);
  const tripClosingExtrasSubtotal = extraKmCharge + tollCharges + permitCharges + parkingCharges + driverAllowanceCharges + otherCharges;
  const extrasGst = tripClosingExtrasSubtotal > 0 ? Math.round(tripClosingExtrasSubtotal * 0.05) : 0;
  const totalClosingExtrasWithGst = tripClosingExtrasSubtotal + extrasGst;

  // Initial Booked Fare vs Scenario Fare
  const initialBookedFare = (booking?.finalTotalFare && totalClosingExtrasWithGst > 0)
    ? Math.max(0, Number(booking.finalTotalFare) - totalClosingExtrasWithGst)
    : Number(booking?.totalFare || 4500);

  // Base Rental Line Item = initialBookedFare minus customerAddons
  const baseFare = Math.max(0, initialBookedFare - addonsTotal);

  // Displayed Total Fare
  const displayedTotalFare = isFinalScenario && booking?.finalTotalFare
    ? Number(booking.finalTotalFare)
    : initialBookedFare;

  const advancePaid = Number(booking?.advancePaid || 0);
  const paidAtDrop = isFinalScenario ? Math.max(0, displayedTotalFare - advancePaid) : 0;
  const balanceDue = isFinalScenario ? 0 : Math.max(0, displayedTotalFare - advancePaid);

  const rentalDurationDays = getRentalDurationDays(booking);

  const cleanRouteCity = (raw) => {
    if (!raw) return "";
    const cleaned = String(raw)
      .replace(/\s*\([^)]*\)/g, "")
      .replace(/\b\d{6}\b/g, "")
      .trim();
    const rawParts = cleaned.includes(",") ? cleaned.split(",") : cleaned.split(/\s*-\s*|\s*\/\s*/);
    const parts = rawParts.map((p) => p.trim()).filter(Boolean);
    const stateRegex =
      /^(?:Tamil\s*Nadu|Karnataka|Kerala|Andhra\s*Pradesh|Telangana|Maharashtra|Gujarat|Rajasthan|Uttar\s*Pradesh|Madhya\s*Pradesh|West\s*Bengal|Bihar|Odisha|Orissa|Punjab|Haryana|Jharkhand|Chhattisgarh|Assam|Uttarakhand|Himachal\s*Pradesh|Tripura|Meghalaya|Manipur|Nagaland|Arunachal\s*Pradesh|Mizoram|Sikkim|Goa|Pondicherry|Puducherry|Jammu\s*(?:and|&)\s*Kashmir|Ladakh|Chandigarh|India|IND)$/i;
    while (parts.length > 1 && stateRegex.test(parts[parts.length - 1])) {
      parts.pop();
    }
    if (parts.length === 0) return String(raw).trim();
    return parts[parts.length - 1];
  };

  const parsedStops = (() => {
    if (Array.isArray(booking?.stops)) return booking.stops;
    if (typeof booking?.stops === "string" && booking.stops.trim()) {
      const trimmed = booking.stops.trim().replace(/^\[|\]$/g, "");
      const hasExplicitSep = /(?:\||->|—)/.test(trimmed);
      const parts = hasExplicitSep
        ? trimmed.split(/\s*(?:\||->|—)\s*/)
        : trimmed.split(/\s*,\s*/);
      return parts.map((s) => s.replace(/["']/g, "").trim()).filter(Boolean);
    }
    return [];
  })();

  const tripTypeRawUpper = String(booking?.tripType || "ONE_WAY").toUpperCase();
  const isRoundTripBooking = tripTypeRawUpper.includes("ROUND");
  const routeChainText = (() => {
    const originName = cleanRouteCity(pickupCity) || cleanRouteCity(booking?.pickupAddress) || "Pickup";
    const destName = cleanRouteCity(dropCity) || cleanRouteCity(booking?.dropAddress) || "Destination";
    const chain = [originName];
    for (const s of parsedStops) {
      const sc = cleanRouteCity(s) || s;
      if (sc && sc.toLowerCase() !== chain[chain.length - 1].toLowerCase()) {
        chain.push(sc);
      }
    }
    if (destName && destName.toLowerCase() !== chain[chain.length - 1].toLowerCase()) {
      chain.push(destName);
    }
    if (isRoundTripBooking && chain.length >= 2 && chain[chain.length - 1].toLowerCase() !== originName.toLowerCase()) {
      chain.push(originName);
    }
    return chain.join(" - ");
  })();

  const invoiceRows = [
    {
      id: "base_rental",
      title: `${tripType} Chauffeur Passenger Rental (${routeChainText})`,
      subtitle:
        activeScenario === 1
          ? `Estimated standard itinerary package • ${rentalDurationDays} Day${rentalDurationDays > 1 ? "s" : ""}`
          : `All-inclusive passenger rental duty (${rentalDurationDays} Day${rentalDurationDays > 1 ? "s" : ""})`,
      sac: "9966",
      qty: `${rentalDurationDays} Day${rentalDurationDays > 1 ? "s" : ""}`,
      rate: baseFare,
      amount: baseFare,
    },
    ...customerAddons.map((a, addonIdx) => ({
      id: `addon_${a.id || "item"}_${addonIdx}`,
      title: `${a.emoji || "✨"} ${a.name}`,
      subtitle: a.description,
      sac: a.sacCode || "9966",
      qty: a.packageQty || "1 Unit",
      rate: Number(a.price || 0),
      amount: Number(a.price || 0),
    })),
  ];

  if (isFinalScenario) {
    if (extraKmCharge > 0) {
      invoiceRows.push({
        id: "closing_extra_km",
        title: "Extra Distance Traveled Beyond Package",
        subtitle: `${extraKm} KM @ ₹${extraKmRate}/km post package limit`,
        sac: "9966",
        qty: `${extraKm} KM`,
        rate: extraKmCharge,
        amount: extraKmCharge,
      });
    }
    if (tollCharges > 0) {
      invoiceRows.push({
        id: "closing_toll_charges",
        title: "Highway Express Tolls & FASTag Receipts",
        subtitle: "Electronic toll plaza charges on route",
        sac: "9966",
        qty: "Actuals",
        rate: tollCharges,
        amount: tollCharges,
      });
    }
    if (permitCharges > 0) {
      invoiceRows.push({
        id: "closing_permit_charges",
        title: "State Border Permit & Entry Taxes",
        subtitle: "Inter-state commercial permit charges",
        sac: "9966",
        qty: "Actuals",
        rate: permitCharges,
        amount: permitCharges,
      });
    }
    if (parkingCharges > 0) {
      invoiceRows.push({
        id: "closing_parking_charges",
        title: "Airport & Station Parking Charges",
        subtitle: "Verified parking receipts",
        sac: "9966",
        qty: "Actuals",
        rate: parkingCharges,
        amount: parkingCharges,
      });
    }
    if (driverAllowanceCharges > 0) {
      invoiceRows.push({
        id: "closing_driver_allowance",
        title: "Chauffeur Night / Extra Duty Allowance",
        subtitle: "Driver outstation / night duty batta",
        sac: "9966",
        qty: "Actuals",
        rate: driverAllowanceCharges,
        amount: driverAllowanceCharges,
      });
    }
    if (otherCharges > 0) {
      invoiceRows.push({
        id: "closing_other_charges",
        title: "Other Verified Trip Expenses",
        subtitle: booking?.otherChargesNotes || "Incidental route expenses",
        sac: "9966",
        qty: "Actuals",
        rate: otherCharges,
        amount: otherCharges,
      });
    }
    if (extrasGst > 0) {
      invoiceRows.push({
        id: "closing_extras_gst",
        title: "GST on Extra Trip Charges (5%)",
        subtitle: "Applicable road transport tax on additional extras",
        sac: "9966",
        qty: "5%",
        rate: extrasGst,
        amount: extrasGst,
      });
    }
  }

  let pickupDateFormatted = "Scheduled Pickup";
  if (booking?.pickupDateTime) {
    try {
      const dt = new Date(booking.pickupDateTime);
      if (!isNaN(dt.getTime())) {
        pickupDateFormatted = dt.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      }
    } catch {
      // fallback
    }
  }

  const currentDateFormatted = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const invNum = booking?.invoiceNumber || `INV-${String(bRef).replace(/[^A-Za-z0-9]/g, "")}`;

  // Travel Itinerary derived breakdown (Scenarios 1 & 2)
  const itineraryData = (() => {
    const spec = booking?.specialInstructions || "";
    const parseSpecNum = (regex) => {
      const m = spec.match(regex);
      if (!m || !m[1]) return null;
      const n = Number(String(m[1]).replace(/,/g, ""));
      return Number.isFinite(n) ? n : null;
    };
    const formatRs = (val) => {
      const num = Number(val || 0);
      if (!Number.isFinite(num)) return "Rs. 0";
      const rounded = Math.round(num * 100) / 100;
      return Number.isInteger(rounded)
        ? `Rs. ${rounded.toLocaleString("en-IN")}`
        : `Rs. ${rounded.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };
    const formatItinDt = (raw) => {
      if (!raw) return "Scheduled Pickup";
      const dt = new Date(raw);
      if (isNaN(dt.getTime())) return "Scheduled Pickup";
      const timeStr = dt
        .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
        .replace("AM", "am")
        .replace("PM", "pm");
      const dateStr = dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      return `${timeStr}, ${dateStr}`;
    };
    const formatItinDateOnly = (raw) => {
      if (!raw) return "";
      const dt = new Date(raw);
      if (isNaN(dt.getTime())) return "";
      return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    };

    const kmLimit =
      Number(booking?.estimatedDistanceKm || booking?.distanceKm || 0) ||
      parseSpecNum(/Distance:\s*([\d,]+(?:\.\d+)?)\s*km/i) ||
      0;
    const perKmRate = parseSpecNum(/Rate:\s*(?:Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)\/km/i) || 0;
    const parsedBaseFare = parseSpecNum(/BaseFare:\s*(?:Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i);
    const parsedBata = parseSpecNum(/DriverAllowance:\s*(?:Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i) || 0;
    const parsedTaxes = parseSpecNum(/Taxes:\s*(?:Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i);

    const gstAmount =
      parsedTaxes && parsedTaxes > 0 ? Math.round(parsedTaxes) : Math.round((initialBookedFare * 5) / 105);
    let baseAndBataAmount = Math.max(0, initialBookedFare - addonsTotal - gstAmount);
    if (parsedBaseFare && parsedBaseFare > 0) {
      const parsedCombined = parsedBaseFare + parsedBata;
      if (Math.abs(parsedCombined - baseAndBataAmount) <= 5) {
        baseAndBataAmount = parsedCombined;
      }
    }

    let baseFareDisplay = formatRs(baseAndBataAmount);
    if (kmLimit > 0 && perKmRate > 0) {
      const checkTotal = kmLimit * perKmRate + parsedBata;
      if (Math.abs(checkTotal - baseAndBataAmount) <= 10) {
        const bataPart =
          parsedBata > 0
            ? ` + ${rentalDurationDays} ${rentalDurationDays === 1 ? "Day" : "Days"} X ${formatRs(Math.round(parsedBata / rentalDurationDays))}`
            : "";
        baseFareDisplay = `${kmLimit} km X ${formatRs(perKmRate)}${bataPart} = ${formatRs(baseAndBataAmount)}`;
      }
    }

    const buildFullAddressText = (fullAddress, cityField, pincode, fallbackText = "") => {
      const addr = (fullAddress || "").trim().replace(/\s{2,}/g, " ");
      const city = (cityField || "").trim().replace(/\s{2,}/g, " ");
      let base = "";
      if (!addr) {
        base = city || fallbackText;
      } else if (!city) {
        base = addr;
      } else {
        const norm = (v) => v.replace(/,?\s*India\s*$/i, "").replace(/\b\d{6}\b/g, "").replace(/,\s*,/g, ",").trim().toLowerCase();
        const addrCore = norm(addr);
        const cityCore = norm(city);
        const addrFirst = addrCore.split(",")[0]?.trim() || "";
        if (cityCore.includes(addrCore) && city.length >= addr.length) {
          base = city;
        } else if (addrCore.includes(cityCore)) {
          base = addr;
        } else if (addrFirst && cityCore.includes(addrFirst) && city.length > addr.length) {
          base = city;
        } else {
          const shortCity = cleanRouteCity(city);
          base = shortCity && addrCore.includes(shortCity.toLowerCase()) ? addr : `${addr}, ${city}`;
        }
      }
      const pin = (pincode || "").trim();
      return base && pin && !base.includes(pin) ? `${base} (Pin: ${pin})` : base;
    };

    const pickupLoc = buildFullAddressText(booking?.pickupAddress, booking?.pickupCity, booking?.pickupPincode, "Pickup Location");

    const isLocalBooking = tripTypeRawUpper.includes("LOCAL") || tripTypeRawUpper.includes("HOURLY");
    const dropLoc = isLocalBooking
      ? ""
      : buildFullAddressText(booking?.dropAddress, booking?.dropCity, booking?.dropPincode, "");

    const tripRaw = tripTypeRawUpper;
    const isRoundTrip = isRoundTripBooking;
    const tripLabel = isRoundTrip
      ? "Round Trip"
      : tripRaw.includes("LOCAL") || tripRaw.includes("HOURLY")
      ? "Local Rental"
      : tripRaw.includes("AIRPORT")
      ? "Airport Transfer"
      : "One Way";

    const tripDetailText = `${routeChainText} (${kmLimit > 0 ? `${kmLimit} km ` : ""}${tripLabel})`;

    let returnDateFormatted = "";
    if (isRoundTrip || booking?.returnDateTime) {
      if (booking?.returnDateTime) {
        returnDateFormatted = formatItinDateOnly(booking.returnDateTime);
      } else if (booking?.pickupDateTime && rentalDurationDays > 1) {
        const rd = new Date(booking.pickupDateTime);
        if (!isNaN(rd.getTime())) {
          rd.setDate(rd.getDate() + rentalDurationDays - 1);
          returnDateFormatted = formatItinDateOnly(rd);
        }
      }
    }

    const carTypeText = (() => {
      const specVeh = spec.match(/Vehicle:\s*([^|]+)/i)?.[1]?.trim();
      const vModel = booking?.assignedVehicleModel || booking?.vehicleModel || booking?.manualVehicleModel;
      const cat = (booking?.vehicleCategory || "AC Sedan").replace(/_/g, " ");
      if (vModel && !/commercial|unknown/i.test(vModel)) return vModel;
      if (specVeh && !/commercial|unknown/i.test(specVeh)) return specVeh;
      return cat;
    })();

    const assignedVehicleText = (() => {
      const m = booking?.assignedVehicleModel || booking?.vehicleModel || booking?.manualVehicleModel || "";
      const n = booking?.assignedVehicleNumber || booking?.vehicleNumber || booking?.manualVehicleNumber || "";
      if (m && n) return `${m} (${n})`;
      return m || n || "Will be shared prior to pickup";
    })();

    const assignedDriverText = (() => {
      const dn = booking?.driverName || booking?.manualDriverName || "";
      const dp = booking?.driverPhone || booking?.manualDriverPhone || "";
      if (dn && dp) return `${dn} \u2022 ${dp}`;
      return dn || dp || "Will be shared 2 hrs prior to pickup";
    })();

    const payStatus = String(booking?.paymentStatus || "").toUpperCase();
    const payMethod = booking?.paymentMethod || "Online / Cash";
    const paymentInstruction =
      payStatus === "PAID" || (advancePaid > 0 && balanceDue === 0)
        ? `Paid in full (${formatRs(initialBookedFare)} via ${payMethod}); any extras payable directly during the trip`
        : advancePaid > 0 && balanceDue > 0
        ? `Advance Paid: ${formatRs(advancePaid)} (${payMethod}). Pay balance ${formatRs(balanceDue)} to driver during the trip with extras (if applicable)`
        : `Pay ${formatRs(initialBookedFare)} to driver during the trip with extras (if applicable)`;

    const extraKmText =
      tripRaw.includes("LOCAL") || tripRaw.includes("HOURLY")
        ? `Usage beyond booked package hours/km limit will be charged at ${formatRs(extraKmRate)}/km plus applicable extra hour charges.`
        : tripRaw.includes("AIRPORT")
        ? `Fixed airport transfer route; additional detours beyond pickup/drop will be charged at ${formatRs(extraKmRate)}/km.`
        : kmLimit > 0
        ? `Distance travelled beyond ${kmLimit} km will be charged at ${formatRs(extraKmRate)}/km.`
        : `Distance travelled beyond package limit will be charged at ${formatRs(extraKmRate)}/km.`;

    const nightAllowancePerNight = parsedBata > 0 ? Math.max(300, Math.round(parsedBata / rentalDurationDays)) : 300;

    return {
      formatRs,
      pickupLoc,
      dropLoc,
      pickupTimeStr: formatItinDt(booking?.pickupDateTime),
      returnDateFormatted,
      tripDetailText,
      carTypeText,
      assignedVehicleText,
      assignedDriverText,
      totalAmountText: `${formatRs(initialBookedFare)} (Inclusive of taxes)`,
      baseFareDisplay,
      gstAmount,
      paymentInstruction,
      extraKmText,
      nightAllowanceText: formatRs(nightAllowancePerNight),
    };
  })();

  const handleSendWhatsApp = async (scenarioNum) => {
    if (sendingScenario) return;
    setSendingScenario(true);
    try {
      const res = await operationsApi.sendScenarioInvoice(
        booking.rawId || booking.id || bRef,
        scenarioNum,
        customerPhone
      );
      if (res?.error) {
        onToast?.({
          type: "error",
          message: res.error.message || "Failed to dispatch WhatsApp document.",
        });
      } else {
        const label =
          scenarioNum === 1
            ? "Booking Estimate"
            : scenarioNum === 2
            ? "Booking Confirmation"
            : "Final Tax Invoice";
        const confirmationMessage =
          typeof res?.data === "string" && res.data.trim()
            ? res.data.trim()
            : `${label} dispatched to ${customerPhone} via WhatsApp!`;
        onToast?.({
          type: "success",
          message: confirmationMessage,
        });
      }
    } catch (err) {
      onToast?.({
        type: "error",
        message: err?.message || "Failed to dispatch WhatsApp message.",
      });
    } finally {
      setSendingScenario(false);
    }
  };

  const handlePrint = async () => {
    if (printing) return;
    setPrinting(true);
    const pdfUrl = `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"}/api/public/bookings/${booking.rawId || booking.id || bRef}/document.pdf?scenario=${activeScenario}`;

    try {
      const response = await fetch(pdfUrl);
      if (!response.ok) throw new Error("Could not load PDF document");
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      let iframe = document.getElementById("scenario-pdf-print-frame");
      if (!iframe) {
        iframe = document.createElement("iframe");
        iframe.id = "scenario-pdf-print-frame";
        iframe.style.position = "fixed";
        iframe.style.top = "-9999px";
        iframe.style.left = "-9999px";
        iframe.style.width = "0px";
        iframe.style.height = "0px";
        iframe.style.border = "none";
        document.body.appendChild(iframe);
      }

      iframe.src = blobUrl;
      iframe.onload = () => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch {
            const printWin = window.open(blobUrl, "_blank");
            if (printWin) printWin.focus();
          } finally {
            setPrinting(false);
          }
        }, 300);
      };
    } catch (err) {
      console.warn("Direct PDF print failed, falling back to window.print():", err);
      window.print();
      setPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 print:p-0 print:bg-white print:static print:z-auto">
      <div
        className="w-full max-w-4xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[96vh] sm:max-h-[92vh] print:max-h-none print:h-auto print:border-none print:shadow-none print:rounded-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-50/80 gap-3 print:hidden">
          <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shrink-0">
                <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  Invoice &amp; Itinerary Center
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                  Booking: <span className="font-mono font-bold text-slate-700">{bRef}</span> • {customerName}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="sm:hidden p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <a
              href={`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"}/api/public/bookings/${booking.rawId || booking.id || bRef}/document.pdf?scenario=${activeScenario}`}
              target="_blank"
              rel="noopener noreferrer"
              download={`GrabRentals_${activeScenario === 3 ? "Invoice" : "Travel_Itinerary"}_${bRef}.pdf`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold shadow-2xs transition flex-1 sm:flex-initial"
            >
              <Download className="w-3.5 h-3.5 text-amber-600" />
              <span>Download PDF</span>
            </a>
            <button
              onClick={handlePrint}
              disabled={printing}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition flex-1 sm:flex-initial cursor-pointer disabled:opacity-60"
            >
              {printing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />
              ) : (
                <Printer className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>{printing ? "Preparing Print..." : "Print"}</span>
            </button>
            <button
              onClick={onClose}
              className="hidden sm:inline-flex p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scenario Selection Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center border-b border-slate-200 bg-slate-100/70 p-1.5 sm:p-2 gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar print:hidden">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-1 overflow-x-auto">
            {/* Scenario 1: Always available */}
            <button
              onClick={() => setSelectedScenario(1)}
              className={`flex-1 min-w-[200px] flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                activeScenario === 1
                  ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                  : "text-slate-600 hover:bg-slate-200/60"
              }`}
            >
              <div className="flex items-center gap-2 text-left">
                <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <FileText className="w-3 h-3" />
                </span>
                <div>
                  <p className="font-bold">Booking Estimate</p>
                  <p className="text-[10px] text-slate-400 font-normal">When Booking Created</p>
                </div>
              </div>
              <span className="text-[10px] uppercase font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-200">
                Provisional
              </span>
            </button>

            {/* Booking Confirmation: Unlocked upon fleet allocation / confirmation */}
            {isScenario2Unlocked && (
              <button
                onClick={() => setSelectedScenario(2)}
                className={`flex-1 min-w-[200px] flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                  activeScenario === 2
                    ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                    : "text-slate-600 hover:bg-slate-200/60"
                }`}
              >
                <div className="flex items-center gap-2 text-left">
                  <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                  </span>
                  <div>
                    <p className="font-bold">Booking Confirmation</p>
                    <p className="text-[10px] text-slate-400 font-normal">When Confirmed (No OTP)</p>
                  </div>
                </div>
                <span className="text-[10px] uppercase font-bold bg-purple-50 text-purple-700 px-2 py-0.5 rounded border border-purple-200">
                  Confirmed
                </span>
              </button>
            )}

            {/* Tax Invoice: Unlocked upon trip completion */}
            {isScenario3Unlocked && (
              <button
                onClick={() => setSelectedScenario(3)}
                className={`flex-1 min-w-[200px] flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                  activeScenario === 3
                    ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                    : "text-slate-600 hover:bg-slate-200/60"
                }`}
              >
                <div className="flex items-center gap-2 text-left">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                  </span>
                  <div>
                    <p className="font-bold">Tax Invoice</p>
                    <p className="text-[10px] text-slate-400 font-normal">When Trip Completed</p>
                  </div>
                </div>
                <span className="text-[10px] uppercase font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-200">
                  Final Tax
                </span>
              </button>
            )}
          </div>

          {SCENARIO_2_ENABLED && !isScenario2Unlocked && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-slate-500 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
              <span>Confirmation Voucher will unlock upon fleet allocation</span>
            </div>
          )}

          {(isScenario2Unlocked || !SCENARIO_2_ENABLED) && !isScenario3Unlocked && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-slate-500 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
              <span>Tax Invoice will unlock upon trip completion</span>
            </div>
          )}
        </div>

        {/* Document Body Area */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-8 space-y-6 bg-slate-50/50 print:p-0 print:bg-white print:overflow-visible">
          
          {/* Main Paper Document Container */}
          <div
            id="scenario-invoice-printable"
            className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-8 shadow-sm space-y-6 overflow-x-auto print:border-none print:shadow-none print:p-0 print:rounded-none print:overflow-visible"
          >
            {activeScenario === 1 || activeScenario === 2 ? (
              <div className="bg-white text-slate-900 border border-slate-200 rounded-xl overflow-hidden max-w-[780px] mx-auto font-sans">
                {/* Top Crisp White Header framed with Midnight Navy & Electric Blue */}
                <div className="bg-white px-6 py-5 text-center border-t-4 border-t-[#0F172A] border-b-2 border-b-[#0082FE]">
                  <div className="flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/brand-logo.png"
                      alt="Grab Rentals"
                      className="h-10 w-auto object-contain"
                    />
                  </div>
                  <h2 className="text-xl font-bold text-[#0F172A] mt-1.5 tracking-tight">
                    Travel Itinerary
                  </h2>
                  <div className="w-12 h-0.5 bg-[#0082FE] mx-auto mt-1.5 rounded-full" />
                </div>

                {/* Inner Itinerary Body */}
                <div className="p-5 sm:p-7 space-y-5 text-[13px] leading-relaxed text-slate-800">
                  {/* Booking Details Section */}
                  <div>
                    <div className="bg-[#F1F5F9] border-l-4 border-[#0082FE] px-3 py-1.5 font-bold text-[#0F172A] text-[13px] rounded-xs">
                      Booking Details:
                    </div>
                    <div className="mt-2.5 space-y-2 pl-4 sm:pl-10 pr-2">
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Booking ID:</span>
                        <span className="col-span-7 sm:col-span-8 font-medium">{bRef}</span>
                      </div>
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Pickup Location:</span>
                        <span className="col-span-7 sm:col-span-8">{itineraryData.pickupLoc}</span>
                      </div>
                      {itineraryData.dropLoc && (
                        <div className="grid grid-cols-12 gap-2">
                          <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Drop Location:</span>
                          <span className="col-span-7 sm:col-span-8">{itineraryData.dropLoc}</span>
                        </div>
                      )}
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Pickup Time:</span>
                        <span className="col-span-7 sm:col-span-8">{itineraryData.pickupTimeStr}</span>
                      </div>
                      {itineraryData.returnDateFormatted && (
                        <div className="grid grid-cols-12 gap-2">
                          <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Return Date:</span>
                          <span className="col-span-7 sm:col-span-8">{itineraryData.returnDateFormatted}</span>
                        </div>
                      )}
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Trip Detail:</span>
                        <span className="col-span-7 sm:col-span-8">{itineraryData.tripDetailText}</span>
                      </div>
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Car Type:</span>
                        <span className="col-span-7 sm:col-span-8">{itineraryData.carTypeText}</span>
                      </div>
                      {activeScenario === 2 && (
                        <>
                          <div className="grid grid-cols-12 gap-2">
                            <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Assigned Vehicle:</span>
                            <span className="col-span-7 sm:col-span-8 font-medium">{itineraryData.assignedVehicleText}</span>
                          </div>
                          <div className="grid grid-cols-12 gap-2">
                            <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Chauffeur Details:</span>
                            <span className="col-span-7 sm:col-span-8 font-medium">{itineraryData.assignedDriverText}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Billing Details Section */}
                  <div>
                    <div className="bg-[#F1F5F9] border-l-4 border-[#0082FE] px-3 py-1.5 font-bold text-[#0F172A] text-[13px] rounded-xs">
                      Billing Details:
                    </div>
                    <div className="mt-2.5 space-y-2 pl-4 sm:pl-10 pr-2">
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Total Amount:</span>
                        <span className="col-span-7 sm:col-span-8 font-bold text-slate-900">
                          {itineraryData.totalAmountText}
                        </span>
                      </div>
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 text-slate-800">a) Base Fare</span>
                        <span className="col-span-7 sm:col-span-8">{itineraryData.baseFareDisplay}</span>
                      </div>
                      {customerAddons.length > 0 && (
                        <>
                          <div className="grid grid-cols-12 gap-2">
                            <span className="col-span-12 text-slate-800">b) Special Services</span>
                          </div>
                          {customerAddons.map((addon, idx) => (
                            <div key={`${addon.id || "addon"}-${idx}`} className="grid grid-cols-12 gap-2 pl-4">
                              <span className="col-span-5 sm:col-span-4 text-slate-700">{addon.name}</span>
                              <span className="col-span-7 sm:col-span-8">
                                {addon.price ? itineraryData.formatRs(addon.price) : "Included"}
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                      <div className="grid grid-cols-12 gap-2">
                        <span className="col-span-5 sm:col-span-4 text-slate-800">
                          {customerAddons.length > 0 ? "c) GST (5%)" : "b) GST (5%)"}
                        </span>
                        <span className="col-span-7 sm:col-span-8">{itineraryData.formatRs(itineraryData.gstAmount)}</span>
                      </div>
                      <div className="grid grid-cols-12 gap-2 pt-1">
                        <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Payment Method:</span>
                        <span className="col-span-7 sm:col-span-8">{itineraryData.paymentInstruction}</span>
                      </div>
                    </div>

                    {/* Extra Charges */}
                    <div className="mt-4 pl-2 sm:pl-4 space-y-1.5 text-[12px] text-slate-800">
                      <p className="font-bold text-slate-900">
                        Extra Charges, if applicable (to be paid to the driver during the trip):
                      </p>
                      <p className="pl-3">a) {itineraryData.extraKmText}</p>
                      <p className="pl-3">
                        b) This fare does not include inter-state tax, toll and parking. Please pay directly to the
                        authorities and collect the receipt.
                      </p>
                      <p className="pl-3">
                        c) For night driving between 09:45 PM to 6:00 AM, a night driving allowance of{" "}
                        {itineraryData.nightAllowanceText} (per night) will need to be paid to the driver.
                      </p>
                    </div>
                  </div>

                  {/* Important T&C Section */}
                  <div>
                    <div className="bg-[#F1F5F9] border-l-4 border-[#0082FE] px-3 py-1.5 font-bold text-[#0F172A] text-[13px] rounded-xs">
                      Important T&amp;C:
                    </div>
                    <ul className="mt-2.5 pl-6 pr-2 space-y-1 text-[11.5px] text-slate-700 list-disc">
                      <li>
                        Your Trip has a KM limit (and Hours limit in case of local rental packages). If your usage
                        exceeds these limits, you will be charged for the excess KM/hours used.
                      </li>
                      <li>
                        The Airport entry/parking charge, if applicable, is not included in the fare unless pre-selected
                        and will be charged extra as per actuals.
                      </li>
                      <li>
                        Selected special services include 5% GST. In case we are unable to fulfill a requested add-on
                        attribute, the charge for that item will be waived.
                      </li>
                      <li>
                        All road toll fees, parking charges, state permit taxes etc. are charged extra and need to be
                        paid directly to the concerned authorities as per actuals.
                      </li>
                      <li>
                        For driving between 09:45 PM to 06:00 AM on any night, an additional night driving allowance will
                        be applicable and payable to the driver.
                      </li>
                      <li>
                        Please ensure you have covered all cities you plan to visit in your itinerary. Adding a new city
                        during the trip may incur additional charges.
                      </li>
                      <li>
                        If your trip involves steep hill climbs, cab AC may need to be switched off temporarily during
                        such climbs.
                      </li>
                      <li>
                        If you have a preference for a route, you can suggest it to the driver, though the driver will
                        use the safest and best suited route.
                      </li>
                      <li>
                        The driver would require periodic tea-breaks and meal-breaks during long journeys, which can be
                        coordinated directly with him.
                      </li>
                      <li>
                        At the end of the trip, please check your belongings carefully before exiting the vehicle.
                      </li>
                      <li>
                        Any discrepancies regarding the bill amount will be considered within 24 hours of invoice
                        generation.
                      </li>
                    </ul>
                    <div className="grid grid-cols-12 gap-2 mt-3 pl-4 sm:pl-10 text-[12px]">
                      <span className="col-span-5 sm:col-span-4 font-bold text-slate-900">Details T&amp;C:</span>
                      <a
                        href="https://grabrentals.in/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="col-span-7 sm:col-span-8 text-[#0082FE] underline hover:text-[#006ed6]"
                      >
                        click here
                      </a>
                    </div>
                  </div>
                </div>

                {/* Bottom Midnight Navy Contact Footer */}
                <div className="bg-[#0F172A] px-5 py-4 border-t-2 border-[#0082FE] grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-[11.5px] text-slate-200">
                  <div>
                    <p className="text-[11px] text-slate-300">In case of any queries reach out to us at:</p>
                    <p className="font-bold text-[#38BDF8]">grabrentals2016@gmail.com</p>
                  </div>
                  <div className="flex items-center justify-start sm:justify-center gap-2 text-[10.5px] font-semibold text-slate-200">
                    <span>Transparent Billing</span>
                    <span className="text-[#38BDF8]">•</span>
                    <span>24x7 Support</span>
                    <span className="text-[#38BDF8]">•</span>
                    <span>Courteous Chauffeur</span>
                  </div>
                  <div className="sm:text-right font-bold">
                    <p className="text-[#38BDF8]">www.grabrentals.in</p>
                    <p className="text-white">+91 9071 100 200</p>
                  </div>
                </div>
              </div>
            ) : (
              <>
            {/* Scenario 3: Branded Official Tax Invoice */}
            <div className="bg-white text-slate-900 border border-slate-200 rounded-xl overflow-hidden max-w-[780px] mx-auto font-sans">
              {/* Top Crisp White Header framed with Midnight Navy & Electric Blue */}
              <div className="bg-white px-5 sm:px-7 py-5 border-t-4 border-t-[#0F172A] border-b-2 border-b-[#0082FE] flex flex-col sm:flex-row justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/brand-logo.png"
                      alt="Grab Rentals"
                      className="h-9 w-auto object-contain"
                    />
                  </div>
                  <p className="text-xs text-slate-800 mt-1.5 font-bold">Grab Rentals</p>
                  <p className="text-[11px] text-slate-500">
                    GSTIN: <span className="font-mono font-bold text-slate-700">29AABCG7890F1Z2</span> • Place of Supply: Karnataka (29)
                  </p>
                  <p className="text-[11px] text-slate-500">Helpline: +91 9071 100 200 • grabrentals2016@gmail.com</p>
                </div>

                <div className="sm:text-right space-y-1 flex flex-col sm:items-end justify-center">
                  <h2 className="text-base sm:text-lg font-black tracking-tight text-[#0F172A]">
                    OFFICIAL TAX INVOICE (SAC: 9966)
                  </h2>
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#F1F5F9] text-[#0082FE] border border-[#0082FE]/30">
                    Tax Invoice • Completed &amp; Settled
                  </span>
                  <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                    <p><span className="text-slate-400">Invoice No:</span> <span className="font-mono font-bold text-[#0F172A]">{invNum}</span></p>
                    <p><span className="text-slate-400">Booking ID:</span> <span className="font-mono font-semibold text-slate-800">{bRef}</span></p>
                    <p><span className="text-slate-400">Invoice Date:</span> {itineraryData.returnDateFormatted || currentDateFormatted} • <span className="font-bold">{tripType}</span></p>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-7 space-y-5 text-[13px] text-slate-800">
                {/* Customer & Route Details Section */}
                <div>
                  <div className="bg-[#F1F5F9] border-l-4 border-[#0082FE] px-3 py-1.5 font-bold text-[#0F172A] text-[13px] rounded-xs mb-3">
                    Customer &amp; Trip Summary:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-4 rounded-xl bg-slate-50/80 border border-slate-200/80">
                    <div className="space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Billed To (Passenger)</span>
                      <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                        <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                        {customerName}
                      </h4>
                      <p className="text-xs text-slate-600 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        {customerPhone}
                      </p>
                      <p className="text-xs text-slate-600 flex items-start gap-1.5 pt-1">
                        <MapPin className="w-3.5 h-3.5 text-[#0082FE] shrink-0 mt-0.5" />
                        <span><strong className="text-slate-800">Pickup:</strong> {itineraryData.pickupLoc}</span>
                      </p>
                      {(itineraryData.dropLoc || dropCity) && (
                        <p className="text-xs text-slate-600 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span><strong className="text-slate-800">Drop:</strong> {itineraryData.dropLoc || dropCity}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 sm:border-l sm:border-slate-200 sm:pl-5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Dispatched Fleet &amp; Route
                      </span>
                      <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Car className="w-3.5 h-3.5 text-[#0082FE]" />
                        {itineraryData.assignedVehicleText}
                      </p>
                      <p className="text-xs text-slate-700">
                        Chauffeur: <span className="font-bold">{itineraryData.assignedDriverText}</span>
                      </p>
                      <p className="text-xs text-slate-600">
                        <strong className="text-slate-800">Route:</strong> {itineraryData.tripDetailText}
                      </p>
                      <p className="text-xs text-slate-500">
                        Pickup: {itineraryData.pickupTimeStr}
                        {itineraryData.returnDateFormatted ? ` • Return: ${itineraryData.returnDateFormatted}` : ""}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Trip Telemetry & Odometer Audit */}
                <div className="p-4 rounded-xl bg-[#0F172A] text-white space-y-2 border-b-2 border-[#0082FE]">
                  <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-2">
                    <span className="font-bold uppercase tracking-wider text-[#38BDF8]">Trip Telemetry &amp; Odometer Audit</span>
                    <span className="text-slate-300">Chauffeur: {booking?.driverName || booking?.manualDriverName || "Assigned Chauffeur"}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs pt-1">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Start Reading</span>
                      <span className="font-mono font-bold text-sm text-slate-100">{booking?.startKm || "—"} KM</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">End Reading</span>
                      <span className="font-mono font-bold text-sm text-slate-100">{booking?.endKm || "—"} KM</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Actual Distance</span>
                      <span className="font-mono font-bold text-sm text-[#38BDF8]">{booking?.actualKm || "—"} KM</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Extra Distance</span>
                      <span className="font-mono font-bold text-sm text-emerald-400">{booking?.extraKm ? `${booking.extraKm} KM` : "0 KM"}</span>
                    </div>
                  </div>
                </div>

                {/* Fare Breakdown Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse border border-slate-200 rounded-lg overflow-hidden">
                    <thead>
                      <tr className="bg-[#F1F5F9] border-b border-slate-200 text-[11px] font-black text-[#0F172A] uppercase tracking-wider">
                        <th className="py-2.5 px-2 text-center w-12">S.No</th>
                        <th className="py-2.5 px-3">Service Description</th>
                        <th className="py-2.5 px-3 text-center">Package / Qty</th>
                        <th className="py-2.5 px-3 text-center">Amount (INR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {invoiceRows.map((row, idx) => (
                        <tr key={`${row.id || "row"}-${idx}`} className="align-middle">
                          <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-500 align-middle">{idx + 1}</td>
                          <td className="py-2.5 px-3 align-middle">
                            <p className="font-bold text-slate-900 leading-relaxed">{row.title}</p>
                            <span className="text-[11px] text-slate-400 leading-normal">{row.subtitle}</span>
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle">{row.qty}</td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900 align-middle">
                            ₹{row.amount.toLocaleString("en-IN")}.00
                          </td>
                        </tr>
                      ))}
                      {(() => {
                        const totalGstIncluded = itineraryData.gstAmount + extrasGst;
                        const taxableSubtotal = Math.max(0, displayedTotalFare - totalGstIncluded);
                        return (
                          <>
                            <tr className="bg-white border-t border-slate-200 text-slate-600">
                              <td colSpan={3} className="py-2 px-4 text-right text-[11px] font-semibold">
                                Taxable Value (Excl. 5% GST)
                              </td>
                              <td className="py-2 px-3 text-center font-mono font-semibold text-slate-800">
                                ₹{taxableSubtotal.toLocaleString("en-IN")}.00
                              </td>
                            </tr>
                            <tr className="bg-white text-slate-600">
                              <td colSpan={3} className="py-2 px-4 text-right text-[11px] font-semibold">
                                Total GST (5%)
                              </td>
                              <td className="py-2 px-3 text-center font-mono font-semibold text-slate-800">
                                ₹{totalGstIncluded.toLocaleString("en-IN")}.00
                              </td>
                            </tr>
                          </>
                        );
                      })()}
                      <tr className="border-t-2 border-slate-300 bg-[#F1F5F9] font-bold text-[#0F172A] align-middle">
                        <td colSpan={3} className="py-2.5 px-4 text-right font-black uppercase text-xs tracking-wider align-middle">
                          Gross Invoice Total (Inclusive of Taxes)
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-black text-sm text-[#0F172A] align-middle">
                          ₹{displayedTotalFare.toLocaleString("en-IN")}.00
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Settlement Summary */}
                <div className="flex flex-col sm:flex-row justify-between gap-6 pt-4 border-t border-slate-200">
                  <div className="text-xs text-slate-600 space-y-1.5 max-w-sm">
                    <p className="font-bold text-[#0F172A] uppercase tracking-wider text-[10px]">
                      Payment Settlement &amp; Tax Compliance
                    </p>
                    <p>• Advance paid online: ₹{advancePaid.toLocaleString("en-IN")}.00 ({booking?.paymentStatus || "Advance Paid"})</p>
                    {paidAtDrop > 0 && (
                      <p className="text-slate-700 font-semibold">
                        • Collected by chauffeur at drop: ₹{paidAtDrop.toLocaleString("en-IN")}.00 ({booking?.paymentMethod || "Cash / UPI"})
                      </p>
                    )}
                    <p className="text-emerald-700 font-bold">
                      ✓ Trip completed and fully settled. Outstanding balance: ₹0.00
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tariff includes vehicle rental, fuel, chauffeur allowance, and 5% GST under SAC 9966.
                    </p>
                  </div>

                  <div className="w-full sm:w-64 space-y-2 text-xs font-semibold text-slate-600 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200">
                    <div className="flex justify-between">
                      <span>Gross Invoice Fare</span>
                      <span className="font-mono text-[#0F172A]">₹{displayedTotalFare.toLocaleString("en-IN")}.00</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>Advance Received</span>
                      <span className="font-mono">- ₹{advancePaid.toLocaleString("en-IN")}.00</span>
                    </div>
                    {paidAtDrop > 0 && (
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>Paid to Driver at Drop</span>
                        <span className="font-mono">- ₹{paidAtDrop.toLocaleString("en-IN")}.00</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-xs font-black text-[#0F172A] pt-2 border-t border-slate-300">
                      <span>Final Settled Balance</span>
                      <span className="text-base font-mono text-emerald-700">₹0.00</span>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 text-center pt-1">
                  Computer-generated Tax Invoice. Valid without physical signature under the Information Technology Act.
                </p>
              </div>

              {/* Unified Midnight Navy Brand Contact Footer */}
              <div className="bg-[#0F172A] px-5 py-4 border-t-2 border-[#0082FE] grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-[11.5px] text-slate-200">
                <div>
                  <p className="text-[11px] text-slate-300">In case of any queries reach out to us at:</p>
                  <p className="font-bold text-[#38BDF8]">grabrentals2016@gmail.com</p>
                </div>
                <div className="flex items-center justify-start sm:justify-center gap-2 text-[10.5px] font-semibold text-slate-200">
                  <span>Transparent Billing</span>
                  <span className="text-[#38BDF8]">•</span>
                  <span>24x7 Support</span>
                  <span className="text-[#38BDF8]">•</span>
                  <span>Courteous Chauffeur</span>
                </div>
                <div className="sm:text-right font-bold">
                  <p className="text-[#38BDF8]">www.grabrentals.in</p>
                  <p className="text-white">+91 9071 100 200</p>
                </div>
              </div>
            </div>
              </>
            )}

          </div>

        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50 print:hidden">
          <div className="text-xs text-slate-500 text-center sm:text-left">
            Dispatching{" "}
            <span className="font-bold text-slate-700">
              {activeScenario === 1
                ? "Booking Estimate"
                : activeScenario === 2
                ? "Booking Confirmation"
                : "Final Tax Invoice"}
            </span>{" "}
            to customer WhatsApp:{" "}
            <span className="font-mono font-bold text-slate-900">{customerPhone}</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => handleSendWhatsApp(activeScenario)}
              disabled={sendingScenario}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {sendingScenario ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {sendingScenario
                  ? "Dispatching..."
                  : activeScenario === 1
                  ? "Send Estimate via WhatsApp"
                  : activeScenario === 2
                  ? "Send Confirmation via WhatsApp"
                  : "Send Tax Invoice via WhatsApp"}
              </span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

