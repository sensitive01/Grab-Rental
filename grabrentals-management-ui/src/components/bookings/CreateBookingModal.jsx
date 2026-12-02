"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { operationsApi } from "@/lib/operationsApi";
import { formatINR, cn } from "@/lib/utils";
import LocationAutocompleteInput from "@/components/ui/LocationAutocompleteInput";
import LocationPickerModal from "@/components/ui/LocationPickerModal";
import PackageSelectDropdown from "@/components/ui/PackageSelectDropdown";
import AirportSearchDropdown, { AIRPORT_LIST } from "@/components/ui/AirportSearchDropdown";
import {
  DEFAULT_LOCAL_PACKAGES,
  fetchLocalPackages,
  parsePackageHours,
  parsePackageKm,
  formatPackageLabel,
} from "@/lib/packageUtils";
import { detectRouteDistance, fetchGoogleRouteDistance } from "@/lib/cities";
import {
  Car,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Clock,
  Sparkles,
  Luggage,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CreditCard,
  Send,
  Navigation,
  Plus,
  Trash2,
  Users,
  Map,
  RefreshCw,
  Check,
  ChevronDown,
  Plane,
  Fuel,
} from "lucide-react";

export const ADDON_CATALOG_OPTIONS = [
  { id: "LANGUAGE", label: "Language Chauffeur", icon: "🗣️", defaultPrice: 199, desc: "Appoint driver fluent in customer's preferred language", hasLanguage: true },
  { id: "LUGGAGE", label: "Luggage / Rooftop Carrier", icon: "🧳", defaultPrice: 249, desc: "Cab with secure luggage rack and waterproof tarpaulin" },
  { id: "NEW_CAR", label: "Guaranteed Car < 3 Years", icon: "✨", defaultPrice: 299, desc: "Pristine, late-model vehicle (model year 2023+)" },
  { id: "PET", label: "Pet Friendly Cab", icon: "🐾", defaultPrice: 500, desc: "Cabin seat protector & pet travel package", hasPet: true },
  { id: "TOLL", label: "FASTag Tolls", icon: "🛣️", defaultPrice: 350, desc: "Pre-booked national & state highway toll charges" },
  { id: "PERMIT", label: "State Permit / Entry Tax", icon: "📋", defaultPrice: 500, desc: "Inter-state border entry tax & commercial permit" },
  { id: "PARKING", label: "Parking Charges", icon: "🅿️", defaultPrice: 100, desc: "Airport / railway / venue parking fees" },
  { id: "ALLOWANCE", label: "Driver Allowance", icon: "👨‍✈️", defaultPrice: 400, desc: "Additional driver day/night allowance" },
  { id: "OTHER", label: "Other Extras", icon: "➕", defaultPrice: 250, desc: "Custom extra charges or special accommodations", hasNotes: true },
];

export const SINGLE_MODELS_CATALOG = [
  {
    id: "dzire",
    modelName: "Maruti Suzuki Dzire",
    category: "SEDAN",
    filterCategory: "SEDAN",
    seating: "4 Seater",
    fuelType: "Diesel",
    ratePerKm: 13.5,
    minKm: 250,
    driverAllowance: 400,
  },
  {
    id: "etios",
    modelName: "Toyota Etios",
    category: "SEDAN",
    filterCategory: "SEDAN",
    seating: "4 Seater",
    fuelType: "Diesel",
    ratePerKm: 13.5,
    minKm: 250,
    driverAllowance: 400,
  },
  {
    id: "aura",
    modelName: "Hyundai Aura",
    category: "SEDAN",
    filterCategory: "SEDAN",
    seating: "4 Seater",
    fuelType: "Diesel",
    ratePerKm: 13.5,
    minKm: 250,
    driverAllowance: 400,
  },
  {
    id: "ertiga",
    modelName: "Maruti Ertiga",
    category: "SUV",
    filterCategory: "SUV",
    seating: "6 Seater",
    fuelType: "Diesel",
    ratePerKm: 18.0,
    minKm: 250,
    driverAllowance: 500,
  },
  {
    id: "carens",
    modelName: "Kia Carens",
    category: "SUV",
    filterCategory: "SUV",
    seating: "6 Seater",
    fuelType: "Diesel",
    ratePerKm: 18.5,
    minKm: 250,
    driverAllowance: 500,
  },
  {
    id: "innova_crysta",
    modelName: "Toyota Innova Crysta",
    category: "INNOVA_CRYSTA",
    filterCategory: "INNOVA",
    seating: "7 Seater",
    fuelType: "Diesel",
    ratePerKm: 23.0,
    minKm: 300,
    driverAllowance: 600,
  },
  {
    id: "innova_hycross",
    modelName: "Toyota Innova Hycross",
    category: "INNOVA_CRYSTA",
    filterCategory: "INNOVA",
    seating: "7 Seater",
    fuelType: "Hybrid / Petrol",
    ratePerKm: 25.0,
    minKm: 300,
    driverAllowance: 600,
  },
  {
    id: "urbania",
    modelName: "Force Urbania",
    category: "TEMPO_TRAVELLER",
    filterCategory: "TEMPO",
    seating: "12 Seater",
    fuelType: "Diesel",
    ratePerKm: 28.0,
    minKm: 300,
    driverAllowance: 700,
  },
  {
    id: "tempo_traveller",
    modelName: "Force Tempo Traveller",
    category: "TEMPO_TRAVELLER",
    filterCategory: "TEMPO",
    seating: "12 Seater",
    fuelType: "Diesel",
    ratePerKm: 26.0,
    minKm: 300,
    driverAllowance: 700,
  },
  {
    id: "camry_luxury",
    modelName: "Toyota Camry / Luxury",
    category: "LUXURY",
    filterCategory: "LUXURY",
    seating: "4 Seater",
    fuelType: "Petrol / Hybrid",
    ratePerKm: 45.0,
    minKm: 250,
    driverAllowance: 1000,
  },
];

const LOCAL_PACKAGE_TARIFFS = {
  "4hr-40km": {
    SEDAN: 1499,
    PRIME_SEDAN: 1699,
    SUV: 2199,
    INNOVA_CRYSTA: 2799,
    TEMPO_TRAVELLER: 3899,
    LUXURY: 4999,
  },
  "8hr-80km": {
    SEDAN: 2299,
    PRIME_SEDAN: 2599,
    SUV: 3299,
    INNOVA_CRYSTA: 4199,
    TEMPO_TRAVELLER: 5899,
    LUXURY: 7999,
  },
  "12hr-120km": {
    SEDAN: 3199,
    PRIME_SEDAN: 3599,
    SUV: 4499,
    INNOVA_CRYSTA: 5699,
    TEMPO_TRAVELLER: 7999,
    LUXURY: 10999,
  },
  "16hr-160km": {
    SEDAN: 4199,
    PRIME_SEDAN: 4699,
    SUV: 5899,
    INNOVA_CRYSTA: 7399,
    TEMPO_TRAVELLER: 10299,
    LUXURY: 13999,
  },
  "24hr-240km": {
    SEDAN: 5999,
    PRIME_SEDAN: 6699,
    SUV: 8299,
    INNOVA_CRYSTA: 10499,
    TEMPO_TRAVELLER: 14999,
    LUXURY: 19999,
  },
};

const AIRPORT_BASE_TARIFFS = {
  SEDAN: 1449,
  PRIME_SEDAN: 1649,
  SUV: 2249,
  INNOVA_CRYSTA: 2949,
  TEMPO_TRAVELLER: 3949,
  LUXURY: 5499,
};

function cleanCityName(fullString) {
  if (!fullString) return "";
  const lower = fullString.toLowerCase();
  if (lower.includes("bangalore") || lower.includes("bengaluru")) return "Bangalore";
  if (lower.includes("chennai") || lower.includes("madras")) return "Chennai";
  if (lower.includes("madurai")) return "Madurai";
  if (lower.includes("coimbatore")) return "Coimbatore";
  if (lower.includes("mysore") || lower.includes("mysuru")) return "Mysore";
  if (lower.includes("salem")) return "Salem";
  if (lower.includes("trichy") || lower.includes("tiruchirappalli")) return "Trichy";
  if (lower.includes("tirunelveli")) return "Tirunelveli";
  if (lower.includes("hyderabad")) return "Hyderabad";
  if (lower.includes("mumbai") || lower.includes("bombay")) return "Mumbai";
  if (lower.includes("pune")) return "Pune";
  if (lower.includes("delhi")) return "Delhi";
  const parts = fullString.split(",").map((p) => p.trim()).filter(Boolean);
  return parts[0] || fullString;
}

function extractPincodeFromDetails(details) {
  if (details?.pincode && /^\d{6}$/.test(String(details.pincode).trim())) {
    return String(details.pincode).trim();
  }
  const addr = details?.formattedAddress || details?.fullAddress || "";
  const match = addr.match(/\b[1-9][0-9]{5}\b/);
  return match ? match[0] : "";
}

export function CreateBookingModal({ isOpen = true, onClose, onSuccess, onToast, isPage = false }) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // Form State
  const [tripType, setTripType] = useState("ONE_WAY");
  const [pickupCity, setPickupCity] = useState("");
  const [dropCity, setDropCity] = useState("");
  const [pickupCoords, setPickupCoords] = useState(null);
  const [dropCoords, setDropCoords] = useState(null);

  // Airport Transfer State (Customer Portal Parity)
  const [airportTripType, setAirportTripType] = useState("drop"); // "drop" = Drop to Airport, "pickup" = Pickup from Airport
  const [selectedAirport, setSelectedAirport] = useState(AIRPORT_LIST[0].name);
  const [airportCoords, setAirportCoords] = useState({ lat: 13.1986, lng: 77.7066 });
  const isAirportDrop = tripType === "AIRPORT" && airportTripType === "drop";
  const isAirportPickup = tripType === "AIRPORT" && airportTripType === "pickup";

  // Local Hourly Package State (Customer Portal Parity)
  const [selectedPackage, setSelectedPackage] = useState("8hr-80km");
  const [localPackages, setLocalPackages] = useState(DEFAULT_LOCAL_PACKAGES);

  // Dynamic Multi-Stop Builder (for Outstation)
  const [stopList, setStopList] = useState([]);

  // Map Picker Modal state
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [mapTarget, setMapTarget] = useState("pickup"); // "pickup" | "drop" | "airport" | "stop-<id>"

  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupPincode, setPickupPincode] = useState("");
  const [dropAddress, setDropAddress] = useState("");
  const [dropPincode, setDropPincode] = useState("");

  // Route & Live Pricing state
  const [backendDistanceKm, setBackendDistanceKm] = useState(null);
  const [liveBackendQuotes, setLiveBackendQuotes] = useState({});
  const [liveVehicles, setLiveVehicles] = useState([]);
  const [isCalculatingPrice, setIsCalculatingPrice] = useState(false);
  const [serviceAvailable, setServiceAvailable] = useState(true);
  const [hasSearchedVehicles, setHasSearchedVehicles] = useState(false);
  const [showStandardFallback, setShowStandardFallback] = useState(false);

  // Manual Overrides & Tariff Calculation Builder
  const [isManualFareOverride, setIsManualFareOverride] = useState(false);
  const [manualTotalFare, setManualTotalFare] = useState("5317");
  const [isManualAdvanceOverride, setIsManualAdvanceOverride] = useState(false);
  const [manualAdvancePaid, setManualAdvancePaid] = useState("5317");

  // Dynamic Tariff Builder State (KM, Rate/KM, Days)
  const [tariffKm, setTariffKm] = useState("");
  const [isManualKmOverride, setIsManualKmOverride] = useState(false);
  const [tariffRatePerKm, setTariffRatePerKm] = useState("13.5");
  const [isManualRateOverride, setIsManualRateOverride] = useState(false);
  const [tariffDays, setTariffDays] = useState("1");

  // Dates default: 1 hour from now
  const [pickupDateTime, setPickupDateTime] = useState(() => {
    const d = new Date(Date.now() + 3600000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [returnDate, setReturnDate] = useState("");

  // Passenger
  const [passengerName, setPassengerName] = useState("");
  const [passengerPhone, setPassengerPhone] = useState("");
  const [passengerEmail, setPassengerEmail] = useState("");
  const [passengerCount, setPassengerCount] = useState(1);

  // Single Model Selection & Vehicle Category (Customer Parity)
  const [selectedModelId, setSelectedModelId] = useState("dzire");
  const [selectedVehicleModel, setSelectedVehicleModel] = useState("Maruti Suzuki Dzire");
  const [vehicleCategory, setVehicleCategory] = useState("SEDAN");
  const [modelFilterCategory, setModelFilterCategory] = useState("ALL");

  // Customer Addons & Extra Charges (Dynamic Dropdown Builder)
  const [activeAddons, setActiveAddons] = useState([]);
  const [selectedAddonType, setSelectedAddonType] = useState("");
  const [addonAmountInput, setAddonAmountInput] = useState("");
  const [addonNotesInput, setAddonNotesInput] = useState("");
  const [addonLanguageChoice, setAddonLanguageChoice] = useState("English");
  const [addonPetType, setAddonPetType] = useState("Dog");
  const [addonPetCount, setAddonPetCount] = useState(1);

  // Financials
  const [paymentStatus, setPaymentStatus] = useState("FULL_PAID");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [paymentUtrNumber, setPaymentUtrNumber] = useState("");
  const [specialNotes, setSpecialNotes] = useState("");

  // Dispatch Mode
  const [dispatchMode, setDispatchMode] = useState("QUEUE"); // "QUEUE" or "DIRECT"
  const [availableVehicles, setAvailableVehicles] = useState([]);
  const [availableDrivers, setAvailableDrivers] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [loadingFleet, setLoadingFleet] = useState(false);

  // Fetch local packages from backend on mount
  useEffect(() => {
    let isMounted = true;
    fetchLocalPackages().then((pkgs) => {
      if (isMounted && Array.isArray(pkgs) && pkgs.length > 0) {
        setLocalPackages(pkgs);
        setSelectedPackage((prev) => (pkgs.some((p) => p.value === prev) ? prev : pkgs[0].value));
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Multi-stop management handlers
  const handleAddStop = () => {
    if (stopList.length >= 5) {
      onToast?.({
        type: "warning",
        message: "Maximum 5 intermediate stops allowed.",
      });
      return;
    }
    setStopList((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substring(2, 9),
        city: "",
        coords: null,
      },
    ]);
  };

  const handleRemoveStop = (id) => {
    setStopList((prev) => prev.filter((s) => s.id !== id));
  };

  const handleUpdateStop = (id, newCity, details = null) => {
    setStopList((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        return {
          ...s,
          city: newCity,
          coords: details?.lat && details?.lng ? { lat: details.lat, lng: details.lng } : s.coords,
        };
      })
    );
  };

  // 1. Route distance & duration calculation based on Trip Type
  const localRoute = useMemo(() => {
    if (tripType === "LOCAL") {
      const km = parsePackageKm(selectedPackage);
      const hours = parsePackageHours(selectedPackage);
      return { distanceKm: km, durationHours: hours, isDetected: true };
    }

    if (tripType === "AIRPORT") {
      const cityPoint = airportTripType === "drop" ? pickupCity.trim() : dropCity.trim();
      if (!cityPoint || !selectedAirport) {
        return { distanceKm: 0, durationHours: 0, isDetected: false };
      }
      const originC = airportTripType === "drop" ? pickupCoords : airportCoords;
      const destC = airportTripType === "drop" ? airportCoords : dropCoords;
      const est = detectRouteDistance(cityPoint, selectedAirport, [], "one-way", {
        originCoords: originC,
        destinationCoords: destC,
      });
      const km = est?.distanceKm && est.distanceKm > 15 ? est.distanceKm : 38;
      const hours = est?.durationHours || Math.round((km / 45) * 10) / 10;
      return { distanceKm: km, durationHours: hours, isDetected: true };
    }

    // Outstation (ONE_WAY / ROUND_TRIP)
    const cleanStops = stopList.map((s) => s.city.trim()).filter(Boolean);
    const stopsCoords = stopList.filter((s) => s.city.trim()).map((s) => s.coords || null);
    if (!pickupCity.trim()) return { distanceKm: 0, durationHours: 0, isDetected: false };
    const destination = dropCity.trim();
    if (!destination) return { distanceKm: 0, durationHours: 0, isDetected: false };
    const isRound = tripType === "ROUND_TRIP";
    return detectRouteDistance(pickupCity.trim(), destination, cleanStops, isRound ? "round-trip" : "one-way", {
      originCoords: pickupCoords,
      destinationCoords: dropCoords,
      stopsCoords,
    });
  }, [tripType, selectedPackage, airportTripType, pickupCity, dropCity, selectedAirport, stopList, pickupCoords, dropCoords, airportCoords]);

  const [googleRoute, setGoogleRoute] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function loadGoogleRoute() {
      if (tripType === "LOCAL") {
        setGoogleRoute(null);
        return;
      }

      let fromAddr = pickupCity.trim();
      let toAddr = dropCity.trim();
      let originC = pickupCoords;
      let destC = dropCoords;
      let cleanStops = [];
      let stopsC = [];

      if (tripType === "AIRPORT") {
        if (!selectedAirport) {
          setGoogleRoute(null);
          return;
        }
        if (airportTripType === "drop") {
          toAddr = selectedAirport;
          destC = airportCoords;
        } else {
          fromAddr = selectedAirport;
          originC = airportCoords;
        }
      } else {
        cleanStops = stopList.map((s) => s.city.trim()).filter(Boolean);
        stopsC = stopList.filter((s) => s.city.trim()).map((s) => s.coords || null);
      }

      if (!fromAddr || !toAddr) {
        setGoogleRoute(null);
        return;
      }

      try {
        const res = await fetchGoogleRouteDistance(
          fromAddr,
          toAddr,
          cleanStops,
          tripType === "ROUND_TRIP" ? "round-trip" : "one-way",
          { originCoords: originC, destinationCoords: destC, stopsCoords: stopsC }
        );
        if (!cancelled) {
          if (res?.isDetected && res.distanceKm > 0) {
            setGoogleRoute(res);
          } else {
            setGoogleRoute(null);
          }
        }
      } catch (err) {
        console.warn("Google route fetch error:", err);
        if (!cancelled) setGoogleRoute(null);
      }
    }

    loadGoogleRoute();
    return () => {
      cancelled = true;
    };
  }, [tripType, airportTripType, pickupCity, dropCity, selectedAirport, stopList, pickupCoords, dropCoords, airportCoords]);

  const effectiveDistanceKm =
    tripType === "LOCAL"
      ? (localRoute.distanceKm || 0)
      : (googleRoute?.distanceKm || localRoute.distanceKm || (backendDistanceKm > 1 ? backendDistanceKm : 0));
  const effectiveDurationHours =
    tripType === "LOCAL"
      ? (localRoute.durationHours || 0)
      : (googleRoute?.durationHours || localRoute.durationHours || (effectiveDistanceKm > 0 ? Math.round((effectiveDistanceKm / 55) * 10) / 10 : 0));

  const availableFleetModels = useMemo(() => {
    if (liveVehicles.length > 0) {
      return liveVehicles.map((v, idx) => {
        const modelName = v.model || v.modelName || v.title || "Standard Fleet";
        const categoryUpper = (v.category || "SEDAN").toUpperCase();
        let filterCat = "SEDAN";
        if (categoryUpper.includes("HATCHBACK") || modelName.toLowerCase().includes("wagon")) filterCat = "HATCHBACK";
        else if (categoryUpper.includes("INNOVA")) filterCat = "INNOVA";
        else if (categoryUpper.includes("SUV")) filterCat = "SUV";
        else if (categoryUpper.includes("TEMPO") || categoryUpper.includes("VAN")) filterCat = "TEMPO";
        else if (categoryUpper.includes("LUXURY")) filterCat = "LUXURY";
        else if (categoryUpper.includes("SEDAN")) filterCat = "SEDAN";

        const seating = v.seatingCapacity
          ? typeof v.seatingCapacity === "string" && v.seatingCapacity.includes("Seat")
            ? v.seatingCapacity
            : `${v.seatingCapacity} Seater`
          : v.seats
          ? `${v.seats} Seater`
          : "4 Seater";

        const price = v.pricing?.totalFare || v.pricing?.displayFare || v.pricing?.baseFare || v.dailyPrice || 0;
        const totalFareNum = Math.round(Number(price));

        const id = v.id || `${modelName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${idx}`;

        return {
          id,
          modelName,
          category: categoryUpper,
          filterCategory: filterCat,
          seating,
          totalFare: totalFareNum,
          fuelType: v.fuelType || "Diesel",
          rawVehicle: v,
        };
      });
    }

    // For manual booking, always fall back to the complete fleet catalog if liveVehicles is empty
    return SINGLE_MODELS_CATALOG;
  }, [liveVehicles]);

  // Derive category filter buttons dynamically based on available models
  const modelFilterTabs = useMemo(() => {
    if (availableFleetModels.length === 0) return [];
    const setCats = new Set(availableFleetModels.map((m) => m.filterCategory));
    const tabs = [{ id: "ALL", label: `All Fleet (${availableFleetModels.length})` }];
    const categoryLabels = {
      HATCHBACK: "Hatchback",
      SEDAN: "Sedan",
      SUV: "SUV",
      INNOVA: "Innova",
      TEMPO: "Tempo / Van",
      LUXURY: "Luxury",
    };
    setCats.forEach((cat) => {
      const count = availableFleetModels.filter((m) => m.filterCategory === cat).length;
      tabs.push({
        id: cat,
        label: `${categoryLabels[cat] || cat} (${count})`,
      });
    });
    return tabs;
  }, [availableFleetModels]);

  // Filter single models by selected tab
  const filteredModels = useMemo(() => {
    if (modelFilterCategory === "ALL") return availableFleetModels;
    return availableFleetModels.filter((m) => m.filterCategory === modelFilterCategory);
  }, [availableFleetModels, modelFilterCategory]);

  // When availableFleetModels updates, ensure a valid model is selected
  useEffect(() => {
    if (availableFleetModels.length > 0) {
      const exists = availableFleetModels.some(
        (m) => m.id === selectedModelId || m.modelName === selectedVehicleModel
      );
      if (!exists) {
        const first = availableFleetModels[0];
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelectedModelId(first.id);
        setSelectedVehicleModel(first.modelName);
        setVehicleCategory(first.category);
      }
    }
  }, [availableFleetModels, selectedModelId, selectedVehicleModel]);

  // Sync tariff builder fields when route distance or selected model changes
  useEffect(() => {
    if (!isManualKmOverride) {
      if (effectiveDistanceKm > 0) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTariffKm(String(effectiveDistanceKm));
      } else if (tripType !== "LOCAL") {
        setTariffKm("");
      }
    }
  }, [effectiveDistanceKm, tripType, isManualKmOverride]);

  useEffect(() => {
    const spec =
      SINGLE_MODELS_CATALOG.find((v) => v.id === selectedModelId) ||
      SINGLE_MODELS_CATALOG.find((v) => v.category === vehicleCategory) ||
      SINGLE_MODELS_CATALOG[0];

    if (!isManualRateOverride && spec?.ratePerKm) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTariffRatePerKm(String(spec.ratePerKm));
    }
    if (!isManualKmOverride && tripType === "LOCAL" && (!effectiveDistanceKm || effectiveDistanceKm === 0) && spec?.minKm) {
      setTariffKm(String(spec.minKm));
    }
  }, [selectedModelId, vehicleCategory, isManualRateOverride, isManualKmOverride, effectiveDistanceKm, tripType]);

  // 2. Compute calculated base fare per entered KM, Amount per 1 KM, and Days
  const getCalculatedBaseFare = useCallback(
    (category, modelId = null) => {
      const spec =
        SINGLE_MODELS_CATALOG.find((v) => v.id === modelId) ||
        SINGLE_MODELS_CATALOG.find((v) => v.category === category) ||
        SINGLE_MODELS_CATALOG[0];

      const kmNum = Math.max(0, Number(tariffKm) || 0);
      const rateNum = Math.max(0, Number(tariffRatePerKm) || (spec ? spec.ratePerKm : 13.5));
      const daysNum = Math.max(1, Number(tariffDays) || 1);

      if (tripType === "LOCAL") {
        const pkgTariff = LOCAL_PACKAGE_TARIFFS[selectedPackage] || LOCAL_PACKAGE_TARIFFS["8hr-80km"];
        let baseCatTariff = pkgTariff[category] || 2299;
        if (modelId === "innova_hycross") baseCatTariff = Math.round(baseCatTariff * 1.08);
        if (modelId === "urbania") baseCatTariff = Math.round(baseCatTariff * 1.05);

        const pkgKm = parsePackageKm(selectedPackage);
        const rawLocalFare = kmNum > pkgKm
          ? baseCatTariff + (kmNum - pkgKm) * rateNum
          : baseCatTariff;
        return Math.round(rawLocalFare * 1.05); // including 5% GST
      }

      if (tripType === "AIRPORT") {
        const base = AIRPORT_BASE_TARIFFS[category] || 1449;
        let modelBase = base;
        if (modelId === "innova_hycross") modelBase = Math.round(base * 1.08);
        if (modelId === "urbania") modelBase = Math.round(base * 1.05);
        const rawAirportFare = kmNum > 40
          ? modelBase + (kmNum - 40) * rateNum
          : modelBase;
        return Math.round(rawAirportFare * 1.05); // including 5% GST
      }

      // Outstation (ONE_WAY / ROUND_TRIP): KM * Rate/KM
      if (kmNum <= 0) {
        return 0;
      }
      const runningFare = kmNum * rateNum;
      return Math.round(runningFare * 1.05); // including 5% GST
    },
    [tariffKm, tariffRatePerKm, tariffDays, tripType, selectedPackage]
  );

  // 3. Dynamic total add-on price
  const addonsTotal = useMemo(() => {
    return activeAddons.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [activeAddons]);

  const handleAddAddon = useCallback(() => {
    if (!selectedAddonType) return;
    const cfg = ADDON_CATALOG_OPTIONS.find((c) => c.id === selectedAddonType);
    if (!cfg) return;

    const parsedAmt = Number(addonAmountInput);
    const amt = !isNaN(parsedAmt) && parsedAmt >= 0 ? parsedAmt : cfg.defaultPrice;

    const newItem = {
      id: selectedAddonType,
      label: cfg.label,
      icon: cfg.icon,
      amount: amt,
      notes: selectedAddonType === "OTHER" ? addonNotesInput.trim() : "",
      language: selectedAddonType === "LANGUAGE" ? addonLanguageChoice : null,
      petType: selectedAddonType === "PET" ? addonPetType : null,
      petCount: selectedAddonType === "PET" ? addonPetCount : null,
    };

    setActiveAddons((prev) => {
      const filtered = prev.filter((item) => item.id !== selectedAddonType);
      return [...filtered, newItem];
    });

    setIsManualFareOverride(false);
    setIsManualAdvanceOverride(false);
    setSelectedAddonType("");
    setAddonAmountInput("");
    setAddonNotesInput("");
  }, [selectedAddonType, addonAmountInput, addonNotesInput, addonLanguageChoice, addonPetType, addonPetCount]);

  const handleRemoveAddon = useCallback((id) => {
    setActiveAddons((prev) => prev.filter((item) => item.id !== id));
    setIsManualFareOverride(false);
    setIsManualAdvanceOverride(false);
  }, []);

  const handleUpdateAddonAmount = useCallback((id, newAmount) => {
    setActiveAddons((prev) =>
      prev.map((item) => (item.id === id ? { ...item, amount: Math.max(0, Number(newAmount) || 0) } : item))
    );
    setIsManualFareOverride(false);
    setIsManualAdvanceOverride(false);
  }, []);

  const availableAddonOptions = useMemo(() => {
    const activeIds = activeAddons.map((a) => a.id);
    return ADDON_CATALOG_OPTIONS.filter((c) => c.id === "OTHER" || !activeIds.includes(c.id));
  }, [activeAddons]);

  // 4. Derived automated total fare and advance amount
  const autoBaseFare = getCalculatedBaseFare(vehicleCategory, selectedModelId);
  const autoTotalFare = autoBaseFare + addonsTotal;

  const currentTotalFareStr = isManualFareOverride ? manualTotalFare : String(autoTotalFare);
  const currentAdvancePaidStr = isManualAdvanceOverride
    ? manualAdvancePaid
    : isManualFareOverride
    ? manualTotalFare
    : String(autoTotalFare);

  const fareNum = Number(currentTotalFareStr) || 0;
  const advanceNum = Number(currentAdvancePaidStr) || 0;
  const balanceDue = Math.max(0, fareNum - advanceNum);

  // Sub-breakdowns for dynamic formula breakdown bar
  const kmNum = Math.max(0, Number(tariffKm) || 0);
  const rateNum = Math.max(0, Number(tariffRatePerKm) || 0);
  const daysNum = Math.max(1, Number(tariffDays) || 1);
  const kmRunningSubtotal = Math.round(kmNum * rateNum);

  const localPkgKm = parsePackageKm(selectedPackage);
  const localExtraKm = Math.max(0, kmNum - localPkgKm);
  const localExtraCharge = Math.round(localExtraKm * rateNum);

  const localBaseFareOnly = useMemo(() => {
    if (tripType !== "LOCAL") return 0;
    const pkgTariff = LOCAL_PACKAGE_TARIFFS[selectedPackage] || LOCAL_PACKAGE_TARIFFS["8hr-80km"];
    let baseCatTariff = pkgTariff[vehicleCategory] || 2299;
    if (selectedModelId === "innova_hycross") baseCatTariff = Math.round(baseCatTariff * 1.08);
    if (selectedModelId === "urbania") baseCatTariff = Math.round(baseCatTariff * 1.05);
    return baseCatTariff;
  }, [tripType, selectedPackage, vehicleCategory, selectedModelId]);

  const localPkgBase = localBaseFareOnly + localExtraCharge;

  const airportBaseFareOnly = useMemo(() => {
    if (tripType !== "AIRPORT") return 0;
    const base = AIRPORT_BASE_TARIFFS[vehicleCategory] || 1449;
    let modelBase = base;
    if (selectedModelId === "innova_hycross") modelBase = Math.round(base * 1.08);
    if (selectedModelId === "urbania") modelBase = Math.round(base * 1.05);
    return modelBase;
  }, [tripType, vehicleCategory, selectedModelId]);

  const airportExtraKm = Math.max(0, kmNum - 40);
  const airportExtraCharge = Math.round(airportExtraKm * rateNum);
  const airportPreGstBase = airportBaseFareOnly + airportExtraCharge;

  const preGstBase =
    tripType === "LOCAL"
      ? localPkgBase
      : tripType === "AIRPORT"
      ? airportPreGstBase
      : kmNum > 0
      ? kmRunningSubtotal
      : 0;
  const gstAmount = Math.max(0, autoBaseFare - preGstBase);

  // Async fetch of backend quotes from /api/vehicles/search
  useEffect(() => {
    let isCancelled = false;

    async function fetchQuotes() {
      setIsCalculatingPrice(true);
      setShowStandardFallback(false);
      try {
        const cleanStops = stopList.map((s) => s.city.trim()).filter(Boolean);
        let fromParam = pickupCity.trim();
        let fromCityClean = cleanCityName(fromParam);
        let toParam = dropCity.trim();
        let toCityClean = cleanCityName(toParam);
        let serviceTypeParam = "OUTSTATION";

        if (tripType === "LOCAL") {
          serviceTypeParam = "LOCAL";
          fromParam = fromCityClean || pickupCity.trim();
          fromCityClean = fromCityClean || pickupCity.trim();
          toParam = selectedPackage || "8hr-80km";
          toCityClean = selectedPackage || "8hr-80km";
        } else if (tripType === "AIRPORT") {
          serviceTypeParam = "AIRPORT";
          fromParam = airportTripType === "drop" ? pickupCity.trim() : selectedAirport;
          fromCityClean = airportTripType === "drop" ? cleanCityName(pickupCity) : selectedAirport;
          toParam = airportTripType === "drop" ? selectedAirport : dropCity.trim();
          toCityClean = airportTripType === "drop" ? selectedAirport : cleanCityName(dropCity);
        }

        if (tripType !== "LOCAL" && (!fromParam || !toParam)) {
          if (!isCancelled) {
            setBackendDistanceKm(null);
            setLiveVehicles([]);
            setLiveBackendQuotes({});
            setIsCalculatingPrice(false);
          }
          return;
        }

        const resolvedRequestKm = googleRoute?.distanceKm || localRoute?.distanceKm || undefined;

        const res = await operationsApi.searchAvailableVehicles({
          from: fromParam,
          fromCity: fromCityClean,
          to: toParam,
          toCity: toCityClean,
          stops: cleanStops.join(" | "),
          tripType: tripType,
          serviceType: serviceTypeParam,
          distanceKm: resolvedRequestKm,
        });

        if (!isCancelled) {
          setHasSearchedVehicles(true);
          if (res?.data) {
            setServiceAvailable(res.data.serviceAvailable !== false);
            const returnedVehicles = Array.isArray(res.data.vehicles) ? res.data.vehicles : [];
            setLiveVehicles(returnedVehicles);

            const quotes = {};
            returnedVehicles.forEach((v) => {
              const price = v.pricing?.totalFare || v.pricing?.displayFare || v.pricing?.baseFare || v.dailyPrice;
              if (price) {
                const numPrice = Math.round(Number(price));
                if (v.category && (!quotes[v.category] || numPrice < quotes[v.category])) {
                  quotes[v.category] = numPrice;
                }
                const raw = (v.model || v.modelName || v.title || "").toLowerCase();
                if (raw.includes("wagon")) quotes["wagonr"] = numPrice;
                if (raw.includes("dzire")) quotes["dzire"] = numPrice;
                if (raw.includes("etios")) quotes["etios"] = numPrice;
                if (raw.includes("aura")) quotes["aura"] = numPrice;
                if (raw.includes("ertiga")) quotes["ertiga"] = numPrice;
                if (raw.includes("carens")) quotes["carens"] = numPrice;
                if (raw.includes("crysta")) quotes["innova_crysta"] = numPrice;
                if (raw.includes("hycross")) quotes["innova_hycross"] = numPrice;
                if (raw.includes("urbania")) quotes["urbania"] = numPrice;
                if (raw.includes("tempo")) quotes["tempo_traveller"] = numPrice;
                if (raw.includes("camry") || raw.includes("luxury")) quotes["camry_luxury"] = numPrice;
              }
            });
            setLiveBackendQuotes(quotes);
            if (res.data.distanceKm && res.data.distanceKm > 1) {
              setBackendDistanceKm(res.data.distanceKm);
            } else {
              setBackendDistanceKm(null);
            }
          } else {
            setLiveVehicles([]);
            setServiceAvailable(false);
          }
        }
      } catch (err) {
        console.warn("Backend vehicle search fallback to local matrix:", err);
        if (!isCancelled) {
          setLiveVehicles([]);
        }
      } finally {
        if (!isCancelled) setIsCalculatingPrice(false);
      }
    }

    fetchQuotes();

    return () => {
      isCancelled = true;
    };
  }, [pickupCity, dropCity, stopList, tripType, airportTripType, selectedAirport, selectedPackage, localRoute.distanceKm, googleRoute?.distanceKm]);

  // Fetch available vehicles & drivers when Direct Allocation is selected
  useEffect(() => {
    if (dispatchMode === "DIRECT" && isOpen) {
      async function loadFleet() {
        setLoadingFleet(true);
        try {
          const [vRes, dRes] = await Promise.all([
            operationsApi.getVehicles("AVAILABLE"),
            operationsApi.getDrivers("AVAILABLE"),
          ]);
          setAvailableVehicles(vRes.data || []);
          setAvailableDrivers(dRes.data || []);
        } catch (err) {
          console.error("Failed to fetch available fleet:", err);
        } finally {
          setLoadingFleet(false);
        }
      }
      loadFleet();
    }
  }, [dispatchMode, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    const failValidation = (message, type = "error") => {
      setSubmitError(message);
      onToast?.({ type, message });
    };

    if (!passengerName.trim()) {
      failValidation("Passenger Name is required.");
      return;
    }
    const cleanDigits = passengerPhone.replace(/[^0-9]/g, "");
    if (!passengerPhone.trim() || cleanDigits.length < 10) {
      failValidation("Please enter a valid 10-digit Passenger Phone Number.");
      return;
    }
    if (!pickupDateTime || !pickupDateTime.trim()) {
      failValidation("Pickup Date & Time is required.");
      return;
    }
    if (!isAirportPickup) {
      if (!pickupCity.trim()) {
        failValidation("Pickup Location / City is required.");
        return;
      }
      if (!pickupAddress.trim()) {
        failValidation("Detailed Pickup Address is required.");
        return;
      }
    } else {
      if (!dropCity.trim()) {
        failValidation("Drop Destination / City is required.");
        return;
      }
      if (!dropAddress.trim()) {
        failValidation("Detailed Destination Address is required.");
        return;
      }
    }
    if (fareNum <= 0) {
      failValidation("Total Fare must be greater than zero.");
      return;
    }

    if (dispatchMode === "DIRECT" && !selectedVehicleId) {
      failValidation("Please select an assigned vehicle for Direct Allocation.", "warning");
      return;
    }

    setSubmitting(true);

    try {
      // Build special instructions string incorporating add-ons, trip details & tariff formula
      const instructionParts = [];
      if (selectedVehicleModel) {
        instructionParts.push(`Vehicle: ${selectedVehicleModel}`);
      }
      if (tripType === "LOCAL") {
        instructionParts.push(`Local Hourly Package: ${formatPackageLabel(selectedPackage)} (${tariffDays} Day${tariffDays > 1 ? "s" : ""})`);
      } else if (tripType === "AIRPORT") {
        instructionParts.push(`Airport Transfer: ${airportTripType === "drop" ? "Drop to Airport" : "Pickup from Airport"} (${selectedAirport})`);
      } else {
        instructionParts.push(`Distance: ${tariffKm} km | Rate: ₹${tariffRatePerKm}/km`);
      }
      if (!isManualFareOverride && gstAmount > 0) {
        instructionParts.push(`BaseFare: ₹${preGstBase} | Taxes: ₹${gstAmount} (5% GST)`);
      }
      if (specialNotes.trim()) instructionParts.push(specialNotes.trim());

      const petAddon = activeAddons.find((a) => a.id === "PET");
      const tollAddon = activeAddons.find((a) => a.id === "TOLL");
      const permitAddon = activeAddons.find((a) => a.id === "PERMIT");
      const parkingAddon = activeAddons.find((a) => a.id === "PARKING");
      const allowanceAddon = activeAddons.find((a) => a.id === "ALLOWANCE");

      activeAddons.forEach((item) => {
        let text = `${item.label} (₹${item.amount})`;
        if (item.id === "LANGUAGE" && item.language) text = `Language Chauffeur (${item.language}) (₹${item.amount})`;
        if (item.id === "PET") text = `Pet Friendly Cab (${item.petType || "Pet"} × ${item.petCount || 1}, Fee: ₹${item.amount})`;
        if (item.id === "OTHER" && item.notes) text = `Other Extras: ${item.notes} (₹${item.amount})`;
        instructionParts.push(text);
      });

      // Determine pickup and drop city based on trip type
      let resolvedPickupCity = pickupCity.trim();
      let resolvedPickupAddress = pickupAddress.trim();
      let resolvedDropCity = dropCity.trim() || pickupCity.trim();
      let resolvedDropAddress = dropAddress.trim();

      if (tripType === "LOCAL") {
        resolvedDropCity = pickupCity.trim();
        resolvedDropAddress = dropAddress.trim() || `${pickupCity.trim()} City Center - Local Usage (${formatPackageLabel(selectedPackage)}, ${tariffDays} Day${tariffDays > 1 ? "s" : ""})`;
      } else if (tripType === "AIRPORT") {
        if (isAirportDrop) {
          resolvedPickupCity = pickupCity.trim();
          resolvedDropCity = selectedAirport;
          resolvedDropAddress = `${selectedAirport} (Departures Terminal)`;
        } else {
          resolvedPickupCity = selectedAirport;
          resolvedPickupAddress = `${selectedAirport} (Arrivals Terminal)`;
          resolvedDropCity = dropCity.trim() || pickupCity.trim();
          resolvedDropAddress = dropAddress.trim() || `${resolvedDropCity} Destination`;
        }
      }

      const cleanStops = tripType === "ONE_WAY" || tripType === "ROUND_TRIP"
        ? stopList.map((s) => s.city.trim()).filter(Boolean)
        : [];
      const stopsSerialized = cleanStops.length > 0 ? cleanStops.join(" | ") : null;

      // Safe ISO datetime string helper (prevents double :00:00)
      const sanitizeIsoDateTime = (dt) => {
        if (!dt) return null;
        const s = String(dt).trim();
        if (!s) return null;
        if (s.length === 10) {
          const timePart = pickupDateTime && pickupDateTime.length >= 16 ? pickupDateTime.slice(11, 16) : "23:59";
          return `${s}T${timePart}:00`;
        }
        if (s.length === 16) return `${s}:00`;
        if (s.length >= 19) return s.slice(0, 19);
        return s;
      };

      const payload = {
        tripType,
        pickupCity: resolvedPickupCity,
        dropCity: resolvedDropCity,
        stops: stopsSerialized,
        pickupAddress: resolvedPickupAddress,
        pickupPincode: isAirportPickup ? null : (pickupPincode.trim() || null),
        dropAddress: resolvedDropAddress,
        dropPincode: isAirportPickup ? (dropPincode.trim() || null) : null,
        pickupDateTime: sanitizeIsoDateTime(pickupDateTime),
        returnDateTime: tripType === "ROUND_TRIP" && returnDate ? sanitizeIsoDateTime(returnDate) : null,
        vehicleCategory,
        passengerCount: Number(passengerCount) || 1,
        passengerName: passengerName.trim(),
        passengerPhone: passengerPhone.trim(),
        passengerEmail: passengerEmail.trim() || null,
        totalFare: fareNum,
        advancePaid: advanceNum,
        paymentStatus,
        paymentMethod,
        paymentUtrNumber: paymentUtrNumber.trim() || null,
        isPetFriendly: Boolean(petAddon),
        petType: petAddon ? (petAddon.petType || "Dog") : null,
        petCount: petAddon ? (Number(petAddon.petCount) || 1) : 0,
        petCharge: petAddon ? (Number(petAddon.amount) || 0) : 0,
        tollCharges: tollAddon ? (Number(tollAddon.amount) || null) : null,
        permitCharges: permitAddon ? (Number(permitAddon.amount) || null) : null,
        parkingCharges: parkingAddon ? (Number(parkingAddon.amount) || null) : null,
        specialInstructions: instructionParts.join(" | "),
        initialStatus: dispatchMode === "DIRECT" ? "CONFIRMED" : "PENDING_ALLOCATION",
        assignedVehicleId: dispatchMode === "DIRECT" && selectedVehicleId ? selectedVehicleId : null,
        assignedDriverId: dispatchMode === "DIRECT" && selectedDriverId ? selectedDriverId : null,
        ratePerKm: Number(tariffRatePerKm) || null,
        driverBata: allowanceAddon ? (Number(allowanceAddon.amount) || null) : null,
        rentalDays: Number(tariffDays) || 1,
        distanceKm: Number(tariffKm) || null,
      };

      const res = await operationsApi.createBooking(payload);

      if (res && res.success) {
        const ref = res.data?.bookingReference || "CREATED";
        onToast?.({
          type: "success",
          message: `Booking #${ref} created successfully! Payment page available at /pay/${ref}`,
        });
        onSuccess?.(res.data);
        if (!isPage) {
          onClose?.();
        }
      } else {
        throw new Error(res?.message || "Failed to create booking.");
      }
    } catch (err) {
      console.error("Create booking error:", err);
      const errMsg = err?.response?.data?.message || err?.message || "Failed to create manual booking.";
      setSubmitError(errMsg);
      onToast?.({
        type: "error",
        message: errMsg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const formElement = (
    <form onSubmit={handleSubmit} className={cn("space-y-6", isPage ? "p-4 sm:p-8" : "p-4 sm:p-6")}>
          {/* Section 1: Passenger Information */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <User className="w-4 h-4 text-amber-500" /> Passenger &amp; Contact Details
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Passenger Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={passengerName}
                  onChange={(e) => setPassengerName(e.target.value)}
                  placeholder="e.g. Arun Kumar"
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Passenger Phone <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={passengerPhone}
                  onChange={(e) => setPassengerPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">Receives automated WhatsApp document</span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Passenger Email <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="email"
                  value={passengerEmail}
                  onChange={(e) => setPassengerEmail(e.target.value)}
                  placeholder="arun@example.com"
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Passenger Count</label>
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={passengerCount}
                  onChange={(e) => setPassengerCount(e.target.value)}
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Trip Type & Itinerary with Location Pickers */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-amber-500" /> Route &amp; Pickup Schedule
              </h4>

              {/* Route / Package Distance Telemetry Badge */}
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-200/80 rounded-full text-[11px] font-bold text-amber-900 shadow-2xs">
                <span
                  className={`w-2 h-2 rounded-full ${
                    effectiveDistanceKm > 0 || tripType === "LOCAL"
                      ? "bg-emerald-500 animate-pulse"
                      : "bg-slate-300"
                  }`}
                />
                {tripType === "LOCAL" ? (
                  <span>
                    Package: <strong className="font-mono">{formatPackageLabel(selectedPackage)}</strong> • {tariffDays} Day{tariffDays > 1 ? "s" : ""} ({parsePackageKm(selectedPackage)} KM / {parsePackageHours(selectedPackage)} hrs)
                  </span>
                ) : tripType === "AIRPORT" ? (
                  <span>
                    {effectiveDistanceKm > 0 ? (
                      <>
                        Airport: <strong className="font-mono">{effectiveDistanceKm} KM</strong> • ~{effectiveDurationHours} hrs drive ({airportTripType === "drop" ? "Drop to Airport" : "Pickup from Airport"})
                      </>
                    ) : (
                      <span className="text-amber-800/80 font-medium">
                        Airport: Enter {airportTripType === "drop" ? "pickup location" : "destination"}
                      </span>
                    )}
                  </span>
                ) : (
                  <span>
                    {effectiveDistanceKm > 0 ? (
                      tripType === "ROUND_TRIP" ? (
                        <>
                          Route: <strong className="font-mono">{effectiveDistanceKm} KM</strong>
                        </>
                      ) : (
                        <>
                          Route: <strong className="font-mono">{effectiveDistanceKm} KM</strong> • ~{effectiveDurationHours} hrs drive
                        </>
                      )
                    ) : (
                      <span className="text-amber-800/80 font-medium">
                        Route: Enter pickup &amp; drop destination
                      </span>
                    )}
                  </span>
                )}
                {isCalculatingPrice && <Loader2 className="w-3 h-3 animate-spin text-amber-600" />}
              </div>
            </div>

            {/* Airport Direction Toggle (Only when tripType === "AIRPORT") */}
            {tripType === "AIRPORT" && (
              <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setAirportTripType("drop")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    airportTripType === "drop"
                      ? "bg-white text-sky-700 shadow-xs border border-slate-200 font-black"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Plane className="w-3.5 h-3.5 text-sky-600" />
                  <span>Drop to Airport</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAirportTripType("pickup")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    airportTripType === "pickup"
                      ? "bg-white text-sky-700 shadow-xs border border-slate-200 font-black"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Plane className="w-3.5 h-3.5 text-emerald-600 rotate-90" />
                  <span>Pickup from Airport</span>
                </button>
              </div>
            )}

            {/* 3-Column Dynamic Inputs Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Column 1: Trip Type Select */}
              <div className="min-w-0">
                <div className="h-5 flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">Trip Type</label>
                </div>
                <div className="relative flex items-center w-full min-w-0">
                  <Navigation className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-500 pointer-events-none shrink-0" />
                  <select
                    value={tripType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setTripType(nextType);
                      if (nextType !== "LOCAL") {
                        setTariffDays("1");
                      }
                      setIsManualFareOverride(false);
                      setIsManualAdvanceOverride(false);
                    }}
                    className="w-full min-w-0 h-[44px] pl-10 pr-9 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all appearance-none cursor-pointer"
                  >
                    <option value="ONE_WAY">One Way Outstation</option>
                    <option value="ROUND_TRIP">Round Trip Outstation</option>
                    <option value="LOCAL">Local Hourly Rental</option>
                    <option value="AIRPORT">Airport Transfer</option>
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none shrink-0" />
                </div>
              </div>

              {/* Column 2 & Column 3 Dynamic Adaptation */}

              {/* CASE A: LOCAL HOURLY RENTAL */}
              {tripType === "LOCAL" && (
                <>
                  {/* Column 2: Rental City */}
                  <div className="min-w-0">
                    <div className="h-5 flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Rental City <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMapTarget("pickup");
                          setIsMapModalOpen(true);
                        }}
                        className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Map className="w-3 h-3" /> Choose on Map
                      </button>
                    </div>
                    <LocationAutocompleteInput
                      value={pickupCity}
                      onChange={(val, coords, details) => {
                        setPickupCity(val);
                        if (details?.formattedAddress) {
                          setPickupAddress(details.formattedAddress);
                        }
                        const pin = extractPincodeFromDetails(details);
                        if (pin) setPickupPincode(pin);
                        if (coords?.lat && coords?.lng) {
                          setPickupCoords({ lat: coords.lat, lng: coords.lng });
                        }
                      }}
                      placeholder="e.g. Bangalore, Karnataka"
                      iconColor="text-emerald-600"
                      onOpenMap={() => {
                        setMapTarget("pickup");
                        setIsMapModalOpen(true);
                      }}
                      required
                    />
                  </div>

                  {/* Column 3: Select Hourly Package Dropdown */}
                  <div className="min-w-0">
                    <div className="h-5 flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Hourly Package <span className="text-rose-500">*</span>
                      </label>
                    </div>
                    <PackageSelectDropdown
                      value={selectedPackage}
                      onChange={(val) => {
                        setSelectedPackage(val);
                        setIsManualFareOverride(false);
                        setIsManualAdvanceOverride(false);
                      }}
                      packages={localPackages}
                    />
                  </div>
                </>
              )}

              {/* CASE B: AIRPORT TRANSFER */}
              {tripType === "AIRPORT" && (
                <>
                  {/* If Drop to Airport: Col 2 is Pickup Location, Col 3 is Drop Airport */}
                  {airportTripType === "drop" ? (
                    <>
                      <div className="min-w-0">
                        <div className="h-5 flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700">
                            Pickup Location <span className="text-rose-500">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setMapTarget("pickup");
                              setIsMapModalOpen(true);
                            }}
                            className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Map className="w-3 h-3" /> Choose on Map
                          </button>
                        </div>
                        <LocationAutocompleteInput
                          value={pickupCity}
                          onChange={(val, coords, details) => {
                            setPickupCity(val);
                            if (details?.formattedAddress) {
                              setPickupAddress(details.formattedAddress);
                            }
                            const pin = extractPincodeFromDetails(details);
                            if (pin) setPickupPincode(pin);
                            if (coords?.lat && coords?.lng) {
                              setPickupCoords({ lat: coords.lat, lng: coords.lng });
                            }
                          }}
                          placeholder="e.g. Indiranagar, Bangalore"
                          iconColor="text-emerald-600"
                          onOpenMap={() => {
                            setMapTarget("pickup");
                            setIsMapModalOpen(true);
                          }}
                          required
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="h-5 flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700">
                            Drop Airport <span className="text-rose-500">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setMapTarget("airport");
                              setIsMapModalOpen(true);
                            }}
                            className="text-[10px] font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Map className="w-3 h-3" /> Choose on Map
                          </button>
                        </div>
                        <AirportSearchDropdown
                          value={selectedAirport}
                          onChange={(val, coords) => {
                            setSelectedAirport(val);
                            if (coords) setAirportCoords(coords);
                            setIsManualFareOverride(false);
                            setIsManualAdvanceOverride(false);
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    /* If Pickup from Airport: Col 2 is Pickup Airport, Col 3 is Drop Destination */
                    <>
                      <div className="min-w-0">
                        <div className="h-5 flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700">
                            Pickup Airport <span className="text-rose-500">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setMapTarget("airport");
                              setIsMapModalOpen(true);
                            }}
                            className="text-[10px] font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Map className="w-3 h-3" /> Choose on Map
                          </button>
                        </div>
                        <AirportSearchDropdown
                          value={selectedAirport}
                          onChange={(val, coords) => {
                            setSelectedAirport(val);
                            if (coords) setAirportCoords(coords);
                            setIsManualFareOverride(false);
                            setIsManualAdvanceOverride(false);
                          }}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="h-5 flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700">
                            Drop Destination <span className="text-rose-500">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setMapTarget("drop");
                              setIsMapModalOpen(true);
                            }}
                            className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Map className="w-3 h-3" /> Choose on Map
                          </button>
                        </div>
                        <LocationAutocompleteInput
                          value={dropCity}
                          onChange={(val, coords, details) => {
                            setDropCity(val);
                            if (details?.formattedAddress) {
                              setDropAddress(details.formattedAddress);
                            }
                            const pin = extractPincodeFromDetails(details);
                            if (pin) setDropPincode(pin);
                            if (coords?.lat && coords?.lng) {
                              setDropCoords({ lat: coords.lat, lng: coords.lng });
                            }
                          }}
                          placeholder="e.g. Koramangala, Bangalore"
                          iconColor="text-rose-500"
                          onOpenMap={() => {
                            setMapTarget("drop");
                            setIsMapModalOpen(true);
                          }}
                          required
                        />
                      </div>
                    </>
                  )}
                </>
              )}

              {/* CASE C: OUTSTATION (ONE_WAY / ROUND_TRIP) */}
              {(tripType === "ONE_WAY" || tripType === "ROUND_TRIP") && (
                <>
                  {/* Column 2: Pickup Location */}
                  <div className="min-w-0">
                    <div className="h-5 flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Pickup Location <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMapTarget("pickup");
                          setIsMapModalOpen(true);
                        }}
                        className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Map className="w-3 h-3" /> Choose on Map
                      </button>
                    </div>
                    <LocationAutocompleteInput
                      value={pickupCity}
                      onChange={(val, coords, details) => {
                        setPickupCity(val);
                        if (details?.formattedAddress) {
                          setPickupAddress(details.formattedAddress);
                        }
                        const pin = extractPincodeFromDetails(details);
                        if (pin) setPickupPincode(pin);
                        if (coords?.lat && coords?.lng) {
                          setPickupCoords({ lat: coords.lat, lng: coords.lng });
                        }
                      }}
                      placeholder="e.g. Chennai, Tamil Nadu"
                      iconColor="text-emerald-600"
                      onOpenMap={() => {
                        setMapTarget("pickup");
                        setIsMapModalOpen(true);
                      }}
                      required
                    />
                  </div>

                  {/* Column 3: Drop Destination / Destination (Round Trip) */}
                  <div className="min-w-0">
                    <div className="h-5 flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        {tripType === "ROUND_TRIP" ? "Destination" : "Drop Destination"} <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMapTarget("drop");
                          setIsMapModalOpen(true);
                        }}
                        className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Map className="w-3 h-3" /> Choose on Map
                      </button>
                    </div>
                    <LocationAutocompleteInput
                      value={dropCity}
                      onChange={(val, coords, details) => {
                        setDropCity(val);
                        if (details?.formattedAddress) {
                          setDropAddress(details.formattedAddress);
                        }
                        if (coords?.lat && coords?.lng) {
                          setDropCoords({ lat: coords.lat, lng: coords.lng });
                        }
                      }}
                      placeholder={tripType === "ROUND_TRIP" ? "e.g. Mysore, Karnataka" : "e.g. Bengaluru, Karnataka"}
                      iconColor="text-rose-500"
                      onOpenMap={() => {
                        setMapTarget("drop");
                        setIsMapModalOpen(true);
                      }}
                      required
                    />
                  </div>
                </>
              )}
            </div>

            {/* Simple Add Stop Button & Dynamic Multi-Stop Builder */}
            {(tripType === "ONE_WAY" || tripType === "ROUND_TRIP") && (
              <div className="space-y-2">
                {stopList.length === 0 ? (
                  <div className="flex justify-end -mt-1">
                    <button
                      type="button"
                      onClick={handleAddStop}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg transition-colors cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-600" /> Add Stop
                    </button>
                  </div>
                ) : (
                  <div className="bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-600" /> Intermediate Stops
                        <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded-full">
                          {stopList.length} stop{stopList.length > 1 ? "s" : ""}
                        </span>
                      </span>
                      {stopList.length < 5 && (
                        <button
                          type="button"
                          onClick={handleAddStop}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-white hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-lg transition-colors cursor-pointer shadow-2xs"
                        >
                          <Plus className="w-3 h-3 text-amber-600" /> Add Another Stop
                        </button>
                      )}
                    </div>

                    <div className="space-y-2 pt-0.5">
                      {stopList.map((stop, idx) => (
                        <div key={stop.id} className="flex items-center gap-2">
                          <div className="w-16 h-[44px] shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-600 bg-white rounded-xl border border-slate-200">
                            Stop {idx + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <LocationAutocompleteInput
                              value={stop.city}
                              onChange={(val, coords) => handleUpdateStop(stop.id, val, coords)}
                              placeholder="e.g. Vellore, Tamil Nadu"
                              iconColor="text-amber-500"
                              onOpenMap={() => {
                                setMapTarget(`stop-${idx}`);
                                setIsMapModalOpen(true);
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setMapTarget(`stop-${idx}`);
                              setIsMapModalOpen(true);
                            }}
                            className="h-[44px] px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl transition-colors cursor-pointer shrink-0"
                            title="Choose location on map"
                          >
                            <Map className="w-3.5 h-3.5 text-amber-600" />
                            <span className="hidden sm:inline">Choose on Map</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStop(stop.id)}
                            className="h-[44px] w-[44px] flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer shrink-0"
                            title="Remove stop"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Pickup Date &amp; Time <span className="text-rose-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={pickupDateTime}
                  onChange={(e) => setPickupDateTime(e.target.value)}
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {tripType === "ROUND_TRIP" && (
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Return Date</label>
                  <input
                    type="date"
                    value={returnDate}
                    min={pickupDateTime ? pickupDateTime.slice(0, 10) : undefined}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              {tripType === "LOCAL" && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">
                      Rental Duration (Days) <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-bold">
                      {tariffDays ? `${tariffDays} Day${Number(tariffDays) > 1 ? "s" : ""}` : "1 Day"}
                    </span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={tariffDays}
                      onChange={(e) => {
                        setTariffDays(e.target.value);
                        setIsManualFareOverride(false);
                        setIsManualAdvanceOverride(false);
                      }}
                      onBlur={() => {
                        if (!tariffDays || Number(tariffDays) < 1) {
                          setTariffDays("1");
                        }
                      }}
                      className="w-full h-[44px] text-xs font-mono font-bold pl-3 pr-14 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      placeholder="1"
                    />
                    <span className="absolute right-3 text-xs font-semibold text-slate-400 pointer-events-none">
                      {Number(tariffDays) > 1 ? "Days" : "Day"}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {!isAirportPickup && (
                <>
                  <div className={isAirportDrop ? "sm:col-span-9" : "sm:col-span-5"}>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Detailed Pickup Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={pickupAddress}
                      onChange={(e) => setPickupAddress(e.target.value)}
                      placeholder="Door No, Street, Landmark"
                      className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className={isAirportDrop ? "sm:col-span-3" : "sm:col-span-2"}>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Pickup Pin Code {isAirportDrop && <span className="text-rose-500">*</span>}
                    </label>
                    <input
                      type="text"
                      required={isAirportDrop}
                      inputMode="numeric"
                      maxLength={6}
                      pattern={isAirportDrop ? "[0-9]{6}" : undefined}
                      title={isAirportDrop ? "Enter 6-digit pickup location pin code" : undefined}
                      value={pickupPincode}
                      onChange={(e) => setPickupPincode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                      placeholder="e.g. 560001"
                      className="w-full h-[44px] text-xs font-mono font-bold px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </>
              )}

              {!isAirportDrop && (
                <div className={isAirportPickup ? "sm:col-span-9" : "sm:col-span-5"}>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Detailed Destination Address{" "}
                    {isAirportPickup ? (
                      <span className="text-rose-500">*</span>
                    ) : (tripType === "LOCAL" || tripType === "ROUND_TRIP") ? (
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    ) : null}
                  </label>
                  <input
                    type="text"
                    required={isAirportPickup}
                    value={dropAddress}
                    onChange={(e) => setDropAddress(e.target.value)}
                    placeholder={
                      tripType === "LOCAL"
                        ? "Local Usage within City (or specific drop landmark)"
                        : "Drop landmark, hotel, or office address"
                    }
                    className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              {isAirportPickup && (
                <div className="sm:col-span-3">
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Drop Pin Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    pattern="[0-9]{6}"
                    title="Enter 6-digit drop location pin code"
                    value={dropPincode}
                    onChange={(e) => setDropPincode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                    placeholder="e.g. 560001"
                    className="w-full h-[44px] text-xs font-mono font-bold px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Customer Add-ons & Extra Charges Dropdown Builder */}
          <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200 space-y-3 mt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Select Customer Add-ons &amp; Extra Charges:
              </span>
              {addonsTotal > 0 && (
                <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                  Total Add-ons: ₹{addonsTotal.toLocaleString("en-IN")}
                </span>
              )}
            </div>

            {/* Dropdown Add Bar */}
            <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-6">
                  <select
                    value={selectedAddonType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedAddonType(val);
                      const cfg = ADDON_CATALOG_OPTIONS.find((c) => c.id === val);
                      if (cfg) {
                        setAddonAmountInput(String(cfg.defaultPrice));
                      } else {
                        setAddonAmountInput("");
                      }
                    }}
                    className="w-full h-[40px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500 focus:bg-white cursor-pointer"
                  >
                    <option value="">
                      {availableAddonOptions.length === 0
                        ? "All standard add-ons added"
                        : "+ Choose Add-on / Extra Charge to Add..."}
                    </option>
                    {availableAddonOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.icon} {opt.label} (+₹{opt.defaultPrice})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4 relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Enter amount"
                    value={addonAmountInput}
                    onChange={(e) => setAddonAmountInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddAddon();
                      }
                    }}
                    disabled={!selectedAddonType}
                    className="w-full h-[40px] pl-7 pr-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500 focus:bg-white disabled:opacity-50"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddAddon}
                    disabled={!selectedAddonType}
                    className="w-full h-[40px] inline-flex items-center justify-center gap-1.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Contextual sub-options */}
              {selectedAddonType === "LANGUAGE" && (
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] font-bold text-slate-600">Preferred Language:</span>
                  <select
                    value={addonLanguageChoice}
                    onChange={(e) => setAddonLanguageChoice(e.target.value)}
                    className="text-xs border border-slate-200 rounded-lg px-2.5 py-1 bg-white font-medium focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Kannada">Kannada</option>
                    <option value="Tamil">Tamil</option>
                    <option value="Telugu">Telugu</option>
                    <option value="Malayalam">Malayalam</option>
                  </select>
                </div>
              )}

              {selectedAddonType === "PET" && (
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-600">Pet Details:</span>
                  <select
                    value={addonPetType}
                    onChange={(e) => setAddonPetType(e.target.value)}
                    className="text-xs border border-slate-200 rounded-lg px-2.5 py-1 bg-white font-medium focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="Dog">Dog</option>
                    <option value="Cat">Cat</option>
                    <option value="Bird">Bird</option>
                    <option value="Other Pet">Other Pet</option>
                  </select>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-500">Count:</span>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      value={addonPetCount}
                      onChange={(e) => setAddonPetCount(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white"
                    />
                  </div>
                </div>
              )}

              {selectedAddonType === "OTHER" && (
                <div className="pt-1">
                  <input
                    type="text"
                    placeholder="Reason for Other Extras (e.g. Hill terrain / Night waiting)"
                    value={addonNotesInput}
                    onChange={(e) => setAddonNotesInput(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:bg-white"
                  />
                </div>
              )}
            </div>

            {/* Active Add-ons List */}
            <div className="space-y-1.5">
              {activeAddons.length === 0 ? (
                <div className="p-3 rounded-xl border border-dashed border-slate-200 bg-white text-center">
                  <p className="text-[11px] font-bold text-slate-600">No add-ons or extra charges added</p>
                  <p className="text-[10px] text-slate-400">Select an item above to add amenities, luggage carrier, toll or permit allowances.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeAddons.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-xl shadow-2xs gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm shrink-0">{item.icon}</span>
                          <span className="text-xs font-bold text-slate-800 truncate">{item.label}</span>
                        </div>
                        {item.language && (
                          <span className="inline-block mt-0.5 text-[10px] font-medium text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                            {item.language}
                          </span>
                        )}
                        {item.petType && (
                          <span className="inline-block mt-0.5 text-[10px] font-medium text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                            {item.petType} × {item.petCount || 1}
                          </span>
                        )}
                        {item.notes && (
                          <p className="text-[10px] text-slate-500 truncate mt-0.5">{item.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="relative">
                          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            value={item.amount}
                            onChange={(e) => handleUpdateAddonAmount(item.id, e.target.value)}
                            className="w-20 pl-5 pr-2 py-1 text-xs font-mono font-bold text-slate-900 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAddon(item.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Remove add-on"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Unique Fleet Model Selection (Single Model Parity - No Images) */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <Car className="w-4 h-4 text-amber-500" /> Unique Fleet Model Selection
              </h4>
              <span className="text-[11px] text-slate-500">
                Select a vehicle model to assign to this booking
              </span>
            </div>

            {/* Category Filter Pills (Customer Parity) */}
            {modelFilterTabs.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 text-xs no-scrollbar flex-nowrap">
                {modelFilterTabs.map((f) => {
                  const isActive = modelFilterCategory === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setModelFilterCategory(f.id)}
                      className={`px-3 py-1 rounded-xl font-bold text-xs transition cursor-pointer shrink-0 border ${
                        isActive
                          ? "bg-amber-500 border-amber-500 text-white shadow-xs font-black"
                          : "bg-slate-100/80 hover:bg-slate-200/80 border-slate-200 text-slate-600"
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Single Vehicle Model Choosing Cards Grid */}
            {filteredModels.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center text-xs font-semibold text-slate-500">
                No vehicles found in this category.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {filteredModels.map((v) => {
                  const isSelected = selectedModelId === v.id || selectedVehicleModel === v.modelName;

                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedModelId(v.id);
                        setSelectedVehicleModel(v.modelName);
                        setVehicleCategory(v.category);
                        setIsManualFareOverride(false);
                        setIsManualAdvanceOverride(false);
                      }}
                      className={`p-3 rounded-2xl border text-left transition relative cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? "bg-amber-50/80 border-amber-500 shadow-sm ring-2 ring-amber-400"
                          : "bg-white border-slate-200 hover:border-amber-300 hover:bg-slate-50/50"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                              {v.seating}
                            </span>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                              {v.filterCategory}
                            </span>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded flex items-center gap-1">
                              <Fuel className="w-2.5 h-2.5 text-emerald-600" />
                              {v.fuelType || "Diesel"}
                            </span>
                          </div>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>

                        <h5 className="text-xs font-black text-slate-900 leading-tight">
                          {v.modelName}
                        </h5>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

          </div>

          {/* Section 5: Pricing & Payment Settlement */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-amber-500" /> Pricing &amp; Payment Settlement
              </h4>

              {isManualFareOverride || isManualKmOverride || isManualRateOverride ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsManualFareOverride(false);
                    setIsManualAdvanceOverride(false);
                    setIsManualKmOverride(false);
                    setIsManualRateOverride(false);
                    setTariffDays("1");
                    const spec =
                      SINGLE_MODELS_CATALOG.find((v) => v.id === selectedModelId) ||
                      SINGLE_MODELS_CATALOG.find((v) => v.category === vehicleCategory) ||
                      SINGLE_MODELS_CATALOG[0];
                    if (spec) {
                      setTariffRatePerKm(String(spec.ratePerKm || 13.5));
                      const isRound = tripType === "ROUND_TRIP";
                      const dist = effectiveDistanceKm > 0 ? effectiveDistanceKm : (isRound ? spec.minKm * 2 : spec.minKm);
                      setTariffKm(String(dist));
                    }
                  }}
                  className="text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-amber-600" /> Reset to Default Tariffs
                </button>
              ) : (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Auto-calculated (Editable)
                </span>
              )}
            </div>

            {/* Interactive Tariff Calculation Builder (KM, Rate/KM, Days, Driver Bata) */}
            <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-amber-600" /> Dynamic Tariff Breakdown
                </span>
                <span className="text-[11px] font-medium text-amber-800">
                  Total Fare auto-updates per entered field
                </span>
              </div>

              {tripType === "LOCAL" && (
                <div className="flex items-center justify-between px-3.5 py-2 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-amber-800 font-bold">Package:</span>
                    <span className="font-mono font-bold text-slate-800">
                      {formatPackageLabel(selectedPackage)}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className="text-amber-900 font-bold">
                      {tariffDays ? `${tariffDays} Day${Number(tariffDays) > 1 ? "s" : ""}` : "1 Day"}
                    </span>
                    <span className="text-slate-400 font-medium">
                      ({parsePackageKm(selectedPackage)} KM / {parsePackageHours(selectedPackage)} hrs included)
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-amber-800 bg-white px-2 py-0.5 rounded-lg border border-amber-200 shadow-2xs shrink-0">
                    Base: ₹{localBaseFareOnly.toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Total Distance (KM) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tariffKm}
                    onChange={(e) => {
                      setTariffKm(e.target.value);
                      setIsManualKmOverride(true);
                      setIsManualFareOverride(false);
                      setIsManualAdvanceOverride(false);
                    }}
                    className="w-full h-[40px] text-xs font-mono font-bold px-3 py-1.5 border border-amber-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="e.g. 80"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    {tripType === "LOCAL"
                      ? `Package included: ${parsePackageKm(selectedPackage)} KM`
                      : tripType === "AIRPORT"
                      ? "Package included: 40 KM"
                      : "Total billable KM"}
                  </span>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Amount / 1 KM (₹/km) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={tariffRatePerKm}
                    onChange={(e) => {
                      setTariffRatePerKm(e.target.value);
                      setIsManualRateOverride(true);
                      setIsManualFareOverride(false);
                      setIsManualAdvanceOverride(false);
                    }}
                    className="w-full h-[40px] text-xs font-mono font-bold px-3 py-1.5 border border-amber-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="e.g. 14.5"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    {tripType === "LOCAL" || tripType === "AIRPORT" ? "Extra KM running rate" : "Vehicle running rate"}
                  </span>
                </div>
              </div>

              {/* Dynamic Live Formula Breakdown Bar */}
              <div className="bg-white/95 border border-amber-200 rounded-xl px-3.5 py-2.5 text-[11px] text-slate-700 font-mono flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {tripType === "LOCAL" ? (
                    localExtraKm > 0 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50/80 border border-amber-200/80 font-bold text-amber-900">
                        [ ({selectedPackage}: ₹{localBaseFareOnly.toLocaleString("en-IN")}) + ({localExtraKm} extra KM × ₹{tariffRatePerKm}/km = ₹{localExtraCharge.toLocaleString("en-IN")}) = ₹{localPkgBase.toLocaleString("en-IN")} ]
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50/80 border border-amber-200/80 font-bold text-amber-900">
                        [ ({selectedPackage} Base = ₹{localPkgBase.toLocaleString("en-IN")}) ]
                      </span>
                    )
                  ) : tripType === "AIRPORT" ? (
                    airportExtraKm > 0 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50/80 border border-amber-200/80 font-bold text-amber-900">
                        [ (Airport 40 KM: ₹{airportBaseFareOnly.toLocaleString("en-IN")}) + ({airportExtraKm} extra KM × ₹{tariffRatePerKm}/km = ₹{airportExtraCharge.toLocaleString("en-IN")}) = ₹{airportPreGstBase.toLocaleString("en-IN")} ]
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50/80 border border-amber-200/80 font-bold text-amber-900">
                        [ (Airport 40 KM Base = ₹{airportPreGstBase.toLocaleString("en-IN")}) ]
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50/80 border border-amber-200/80 font-bold text-amber-900">
                      [ ({tariffKm || 0} KM × ₹{tariffRatePerKm}/km) = ₹{kmRunningSubtotal.toLocaleString("en-IN")} ]
                    </span>
                  )}

                  {addonsTotal > 0 && (
                    <>
                      <span className="text-slate-400 font-bold">+</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200/80 font-bold text-emerald-900">
                        [ Add-ons: ₹{addonsTotal.toLocaleString("en-IN")} ]
                      </span>
                    </>
                  )}

                  {gstAmount > 0 && (
                    <>
                      <span className="text-slate-400 font-bold">+</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-700">
                        [ 5% GST: ₹{gstAmount.toLocaleString("en-IN")} ]
                      </span>
                    </>
                  )}
                </div>
                <div className="font-black text-amber-950 text-xs px-2.5 py-1 bg-amber-100/90 border border-amber-300 rounded-lg">
                  = ₹{autoTotalFare.toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Total Ride Fare (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={currentTotalFareStr}
                  onChange={(e) => {
                    setManualTotalFare(e.target.value);
                    setIsManualFareOverride(true);
                  }}
                  className="w-full h-[44px] text-sm font-mono font-bold px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Advance Amount Paid (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={currentAdvancePaidStr}
                  onChange={(e) => {
                    const val = e.target.value;
                    setManualAdvancePaid(val);
                    setIsManualAdvanceOverride(true);
                    const advVal = Math.max(0, Number(val) || 0);
                    if (advVal <= 0) {
                      setPaymentStatus("PENDING");
                    } else if (fareNum > 0 && advVal >= fareNum) {
                      setPaymentStatus("FULL_PAID");
                    } else {
                      setPaymentStatus("ADVANCE_PAID");
                    }
                  }}
                  className="w-full h-[44px] text-sm font-mono font-bold text-emerald-700 px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Balance Due at Drop</label>
                <div className="w-full h-[44px] flex items-center text-sm font-mono font-black px-3 py-2 border border-slate-200 bg-slate-50 rounded-xl text-amber-800">
                  ₹{balanceDue.toLocaleString("en-IN")}.00
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Payment Status</label>
                <select
                  value={paymentStatus}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setPaymentStatus(nextStatus);
                    if (nextStatus === "PENDING") {
                      setManualAdvancePaid("0");
                      setIsManualAdvanceOverride(true);
                    } else if (nextStatus === "FULL_PAID") {
                      setManualAdvancePaid(String(fareNum));
                      setIsManualAdvanceOverride(false);
                    } else if (nextStatus === "ADVANCE_PAID") {
                      if (advanceNum <= 0 || advanceNum >= fareNum) {
                        setManualAdvancePaid(String(Math.round(fareNum * 0.2)));
                        setIsManualAdvanceOverride(true);
                      }
                    }
                  }}
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="FULL_PAID">FULL_PAID (Fully Prepaid)</option>
                  <option value="ADVANCE_PAID">ADVANCE_PAID (Advance Received)</option>
                  <option value="PENDING">PENDING (Cash on Drop)</option>
                  <option value="UNDER_REVIEW">UNDER_REVIEW (UPI Proof Uploaded)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Payment Mode</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="UPI">UPI / QR Code</option>
                  <option value="CASH">Cash / Spot Payment</option>
                  <option value="BANK_TRANSFER">NEFT / Bank Transfer</option>
                  <option value="CARD">Credit / Debit Card</option>
                  <option value="PAY_AT_DROP">Pay directly to Chauffeur</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">UTR / Transaction Ref</label>
                <input
                  type="text"
                  value={paymentUtrNumber}
                  onChange={(e) => setPaymentUtrNumber(e.target.value)}
                  placeholder="Bank UTR or Cash receipt"
                  className="w-full h-[44px] text-xs px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Special Dispatch Notes</label>
              <textarea
                rows="2"
                value={specialNotes}
                onChange={(e) => setSpecialNotes(e.target.value)}
                placeholder="e.g. VIP passenger, child safety seat requested, specific landmark note..."
                className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Inline Submit Error Banner */}
          {submitError && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span className="flex-1 font-medium">{submitError}</span>
            </div>
          )}

          {/* Modal Footer Controls */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              Automated WhatsApp notification will be dispatched to:{" "}
              <span className="font-mono font-bold text-slate-900">{passengerPhone || "—"}</span>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={submitting}
                className="w-full sm:w-auto justify-center"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="amber"
                size="sm"
                icon={Send}
                isLoading={submitting}
                disabled={submitting}
                className="w-full sm:w-auto justify-center"
              >
                {submitting ? "Creating Reservation..." : "Create Booking & Dispatch"}
              </Button>
            </div>
          </div>
        </form>
  );

  return (
    <>
      {isPage ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-4 py-3 sm:px-8 sm:py-5 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-base sm:text-lg flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Create Manual Booking &amp; Reservation
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Customer-portal location picker, intermediate stops &amp; automated vehicle pricing engine
              </p>
            </div>
          </div>
          {formElement}
        </div>
      ) : (
        <Modal
          isOpen={isOpen}
          onClose={onClose}
          title="Create Manual Booking & Reservation"
          subtitle="Customer-portal location picker, intermediate stops & automated vehicle pricing engine"
          size="xl"
        >
          {formElement}
        </Modal>
      )}

      {/* Interactive Location Picker Modal (Map & Pin) */}
      {isMapModalOpen && (
        <LocationPickerModal
          isOpen={isMapModalOpen}
          onClose={() => setIsMapModalOpen(false)}
          activeTarget={mapTarget}
          pickupValue={pickupCity}
          dropValue={dropCity}
          airportValue={selectedAirport}
          tripType={tripType === "ROUND_TRIP" ? "round-trip" : "one-way"}
          stops={stopList.map((s) => s.city)}
          allowTargetSwitch={!String(mapTarget || "").startsWith("stop-")}
          allowStops={!String(mapTarget || "").startsWith("stop-")}
          maxStops={5}
          initialPickupCoords={pickupCoords}
          initialDropCoords={dropCoords}
          initialAirportCoords={airportCoords}
          initialStopsCoords={stopList.map((s) => s.coords)}
          onSelect={(selectedLocation, coords, target, allValues, details) => {
            if (target === "pickup") {
              setPickupCity(selectedLocation);
              const resolvedPickupAddr = details?.formattedAddress || details?.fullAddress || allValues?.pickupDetails?.formattedAddress || allValues?.pickupDetails?.fullAddress;
              if (resolvedPickupAddr) {
                setPickupAddress(resolvedPickupAddr);
              }
              const pin = extractPincodeFromDetails(details || allValues?.pickupDetails);
              if (pin) setPickupPincode(pin);
              if (coords) setPickupCoords(coords);
            } else if (target === "drop") {
              setDropCity(selectedLocation);
              const resolvedDropAddr = details?.formattedAddress || details?.fullAddress || allValues?.dropDetails?.formattedAddress || allValues?.dropDetails?.fullAddress;
              if (resolvedDropAddr) {
                setDropAddress(resolvedDropAddr);
              }
              const dropPin = extractPincodeFromDetails(details || allValues?.dropDetails);
              if (dropPin) setDropPincode(dropPin);
              if (coords) setDropCoords(coords);
            } else if (target === "airport") {
              setSelectedAirport(selectedLocation);
              if (coords) setAirportCoords(coords);
            } else if (target && target.startsWith("stop-")) {
              const rawKey = target.replace("stop-", "");
              const stopIdx = parseInt(rawKey, 10);
              setStopList((prev) =>
                prev.map((s, i) => {
                  if (i === stopIdx || s.id === rawKey) {
                    return {
                      ...s,
                      city: selectedLocation || s.city,
                      coords: coords?.lat && coords?.lng ? coords : s.coords,
                    };
                  }
                  return s;
                })
              );
            }

            if (allValues && !String(target || "").startsWith("stop-")) {
              if (allValues.pickup && target !== "pickup") setPickupCity(allValues.pickup);
              const allPickupAddr = allValues.pickupDetails?.formattedAddress || allValues.pickupDetails?.fullAddress;
              if (allPickupAddr && target !== "pickup" && !pickupAddress) {
                setPickupAddress(allPickupAddr);
              }
              if (allValues.pickupDetails) {
                const pin = extractPincodeFromDetails(allValues.pickupDetails);
                if (pin) setPickupPincode(pin);
              }
              if (allValues.drop && target !== "drop") setDropCity(allValues.drop);
              const allDropAddr = allValues.dropDetails?.formattedAddress || allValues.dropDetails?.fullAddress;
              if (allDropAddr && target !== "drop" && !dropAddress) {
                setDropAddress(allDropAddr);
              }
              if (allValues.dropDetails) {
                const dropPin = extractPincodeFromDetails(allValues.dropDetails);
                if (dropPin) setDropPincode(dropPin);
              }
              if (allValues.airport && target !== "airport") setSelectedAirport(allValues.airport);
              if (Array.isArray(allValues.stops)) {
                setStopList((prev) =>
                  allValues.stops.map((cityName, i) => ({
                    id: prev[i]?.id || Math.random().toString(36).substring(2, 9),
                    city: cityName,
                    coords: allValues.stopsCoords?.[i] || prev[i]?.coords || null,
                  }))
                );
              }
            }

            setIsMapModalOpen(false);
          }}
          onSelectPickup={(val, coords, details) => {
            setPickupCity(val);
            const resolvedAddr = details?.formattedAddress || details?.fullAddress;
            if (resolvedAddr) {
              setPickupAddress(resolvedAddr);
            }
            const pin = extractPincodeFromDetails(details);
            if (pin) setPickupPincode(pin);
            if (coords) setPickupCoords(coords);
          }}
          onSelectDrop={(val, coords, details) => {
            setDropCity(val);
            const resolvedAddr = details?.formattedAddress || details?.fullAddress;
            if (resolvedAddr) {
              setDropAddress(resolvedAddr);
            }
            const dropPin = extractPincodeFromDetails(details);
            if (dropPin) setDropPincode(dropPin);
            if (coords) setDropCoords(coords);
          }}
          onSelectAirport={(val, coords) => {
            setSelectedAirport(val);
            if (coords) setAirportCoords(coords);
          }}
        />
      )}
    </>
  );
}
