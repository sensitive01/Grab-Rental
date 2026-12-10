"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { X, MapPin, Calendar, Clock, ArrowRight, Plus, Minus, ChevronDown } from "lucide-react";
import CityAutocompleteInput from "@/components/booking/CityAutocompleteInput";
import LocationPickerModal from "@/components/booking/LocationPickerModal";
import TimeSelectDropdown from "@/components/booking/TimeSelectDropdown";
import PackageSelectDropdown from "@/components/booking/PackageSelectDropdown";
import { fetchLocalPackages, getCachedLocalPackages } from "@/lib/packageUtils";
import { 
  formatLocalDate,
  getMinPickupDate,
  generateTimeSlots,
  getDefaultPickupDateTime,
  isDateTimeInPast
} from "@/lib/dateTimeUtils";
import { findCityCoordinates, isSameCityOrLocation } from "@/lib/cities";
import { useToast } from "@/context/ToastContext";

export default function ModifyBookingModal({ isOpen, onClose, currentTrip, onSave }) {
  const toast = useToast();
  const isLocal = currentTrip?.serviceType === "LOCAL" || (currentTrip?.to && currentTrip.to.toLowerCase().includes("hr"));
  const isAirport = currentTrip?.serviceType === "AIRPORT" || (currentTrip?.tripType && currentTrip.tripType.toLowerCase().includes("airport"));
  const [from, setFrom] = useState(currentTrip?.from || "Bangalore, Karnataka");
  const [to, setTo] = useState(currentTrip?.to || (isLocal ? "8hr-80km" : "Coimbatore, Tamil Nadu"));
  const [pickupDetails, setPickupDetails] = useState(currentTrip?.pickupDetails || null);
  const [dropDetails, setDropDetails] = useState(currentTrip?.dropDetails || null);
  const [pickupCoords, setPickupCoords] = useState(currentTrip?.pickupCoords || null);
  const [dropCoords, setDropCoords] = useState(currentTrip?.dropCoords || null);
  const [stopsCoords, setStopsCoords] = useState(currentTrip?.stopsCoords || []);
  const [stops, setStops] = useState(() => {
    if (Array.isArray(currentTrip?.stops)) return currentTrip.stops;
    if (typeof currentTrip?.stops === "string" && currentTrip.stops.trim()) {
      return currentTrip.stops.split("|").map((s) => s.trim()).filter(Boolean);
    }
    return [];
  });
  const [tripType, setTripType] = useState(currentTrip?.tripType || (isLocal ? "Hourly Package" : "One way"));
  const defaultDT = getDefaultPickupDateTime();
  const [date, setDate] = useState(currentTrip?.date || defaultDT.date);
  const [time, setTime] = useState(currentTrip?.time || defaultDT.time);
  const [dropDate, setDropDate] = useState(currentTrip?.dropDate || currentTrip?.returnDate || "");
  const [localPackages, setLocalPackages] = useState(() => getCachedLocalPackages() || []);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [mapTarget, setMapTarget] = useState("pickup");

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    if (isOpen && currentTrip) {
      setFrom(currentTrip.from || "Bangalore, Karnataka");
      setTo(currentTrip.to || (isLocal ? "8hr-80km" : "Coimbatore, Tamil Nadu"));
      setPickupDetails(currentTrip.pickupDetails || null);
      setDropDetails(currentTrip.dropDetails || null);
      setPickupCoords(currentTrip.pickupCoords || null);
      setDropCoords(currentTrip.dropCoords || null);
      setStopsCoords(currentTrip.stopsCoords || []);
      if (Array.isArray(currentTrip.stops)) {
        setStops(currentTrip.stops);
      } else if (typeof currentTrip.stops === "string" && currentTrip.stops.trim()) {
        setStops(currentTrip.stops.split("|").map((s) => s.trim()).filter(Boolean));
      } else {
        setStops([]);
      }
      setTripType(currentTrip.tripType || (isLocal ? "Hourly Package" : "One way"));
      setDate(currentTrip.date || defaultDT.date);
      setTime(currentTrip.time || defaultDT.time);
      setDropDate(currentTrip.dropDate || currentTrip.returnDate || "");
    }
  }, [isOpen, currentTrip]);

  useEffect(() => {
    let isMounted = true;
    fetchLocalPackages().then((pkgs) => {
      if (isMounted && Array.isArray(pkgs) && pkgs.length > 0) {
        setLocalPackages(pkgs);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const minPickup = getMinPickupDate();
  const minDateStr = formatLocalDate(minPickup);
  const minHour = minPickup.getHours();
  const minMin = minPickup.getMinutes();

  const allTimeSlots = useMemo(() => generateTimeSlots(15), []);

  const availableTimeSlots = useMemo(() => {
    const isToday = date === minDateStr;
    if (!isToday) return allTimeSlots;
    return allTimeSlots.filter((slot) => {
      const [sh, sm] = slot.value.split(":").map(Number);
      return sh > minHour || (sh === minHour && sm >= minMin);
    });
  }, [date, minDateStr, minHour, minMin, allTimeSlots]);

  // If selected time is not in available slots, snap to first available
  useEffect(() => {
    if (availableTimeSlots.length > 0 && !availableTimeSlots.some((s) => s.value === time)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTime(availableTimeSlots[0].value);
    }
  }, [availableTimeSlots, time]);

  const handleDateChange = (newDate) => {
    setDate(newDate);
  };

  if (!isOpen) return null;

  const handleAddStop = () => {
    if (stops.length >= 3) return;
    setStops([...stops, ""]);
  };

  const handleRemoveStop = (idx) => {
    setStops(stops.filter((_, i) => i !== idx));
  };

  const handleStopChange = (idx, val) => {
    const updated = [...stops];
    updated[idx] = val;
    setStops(updated);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validStops = stops.filter((s) => s && s.trim());

    if (!isLocal && !isAirport) {
      const cleanFromText = (from || "").toLowerCase().trim();
      const cleanToText = (to || "").toLowerCase().trim();
      if (cleanFromText && cleanToText && cleanFromText === cleanToText) {
        toast.error("Pickup and drop destination cannot be the same location.", "Invalid Destination");
        return;
      }
      if (validStops.length === 0 && isSameCityOrLocation(from, to)) {
        toast.warning(
          "Outstation trips require travel between different cities. For intra-city rides, please select Local Hourly Packages.",
          "Same City Detected"
        );
        return;
      }
    }

    const resolvedPickupCoords = pickupCoords || (pickupDetails?.lat && pickupDetails?.lng ? { lat: pickupDetails.lat, lng: pickupDetails.lng } : null) || findCityCoordinates(from);
    const resolvedDropCoords = dropCoords || (dropDetails?.lat && dropDetails?.lng ? { lat: dropDetails.lat, lng: dropDetails.lng } : null) || findCityCoordinates(to);

    onSave({
      ...currentTrip,
      from,
      to,
      fromCity: pickupDetails?.city || (from ? from.split(",")[0].trim() : currentTrip?.fromCity),
      fromState: pickupDetails?.state || currentTrip?.fromState,
      toCity: dropDetails?.city || (to ? to.split(",")[0].trim() : currentTrip?.toCity),
      pickupDetails: pickupDetails || currentTrip?.pickupDetails,
      dropDetails: dropDetails || currentTrip?.dropDetails,
      pickupCoords: resolvedPickupCoords,
      dropCoords: resolvedDropCoords,
      stopsCoords: stopsCoords,
      stops: (isLocal || isAirport) ? "" : validStops.join("|"),
      tripType: isLocal ? "Hourly Package" : (tripType || "One way"),
      serviceType: isLocal ? "LOCAL" : isAirport ? "AIRPORT" : (currentTrip?.serviceType || "OUTSTATION"),
      date,
      time,
      dropDate: tripType.toLowerCase().includes("round") ? dropDate : undefined,
      returnDate: tripType.toLowerCase().includes("round") ? dropDate : undefined
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5">
        
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-xl font-black text-slate-900 tracking-tight">
              {isLocal ? "Modify Local Package Booking" : isAirport ? "Modify Airport Transfer" : "Modify Outstation Trip"}
            </h3>
            <p className="text-xs text-slate-500">
              {isLocal ? "Update your pickup city, hourly rental package, and schedule" : isAirport ? "Update your pickup location, airport, and schedule" : "Update your pickup location, route, and schedule"}
            </p>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          
          {/* Trip Type (Outstation only) */}
          {!isLocal && !isAirport && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700 block">Trip Type</label>
                {stops.length < 3 && (
                  <button
                    type="button"
                    onClick={handleAddStop}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 hover:text-amber-700 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Stop</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {["One way", "Round trip"].map((type) => (
                  <button
                    type="button"
                    key={type}
                    onClick={() => setTripType(type)}
                    className={`py-2.5 px-3 rounded-xl font-extrabold border transition-all text-center cursor-pointer ${
                      tripType.toLowerCase().includes(type.toLowerCase().slice(0, 3)) 
                        ? "border-amber-500 bg-amber-50 text-amber-800" 
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Route: Pickup City */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700 block">Pickup City</label>
              <button
                type="button"
                onClick={() => {
                  setMapTarget("pickup");
                  setIsMapModalOpen(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0082fe] hover:text-[#006ed6] hover:underline cursor-pointer group"
              >
                <MapPin className="w-3 h-3 text-[#0082fe] group-hover:scale-110 transition-transform" />
                <span>Choose on Map</span>
              </button>
            </div>
            <CityAutocompleteInput
              value={from}
              onChange={(val, coords, details) => {
                setFrom(val);
                setPickupCoords(coords || (details?.lat && details?.lng ? { lat: details.lat, lng: details.lng } : null) || findCityCoordinates(val));
                if (details) setPickupDetails(details);
              }}
              placeholder="Enter pickup city..."
              iconColor="text-emerald-600"
              inputClassName="py-2.5 rounded-xl"
              required
            />
          </div>

          {/* If Local: Package Selection Dropdown */}
          {isLocal ? (
            <div>
              <label className="font-bold text-slate-700 block mb-1">Rental Package</label>
              <PackageSelectDropdown
                value={to}
                onChange={(val) => setTo(val)}
                packages={localPackages}
              />
            </div>
          ) : (
            <>
              {/* Intermediate Stops */}
              {stops.map((stop, index) => (
                <div key={index} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-purple-700 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-purple-500 inline-block"></span>
                      Stop {index + 1}
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setMapTarget(`stop-${index}`);
                          setIsMapModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-600 hover:text-purple-700 hover:underline cursor-pointer"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Choose on Map</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStop(index)}
                        className="text-[10px] font-bold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <CityAutocompleteInput
                    value={stop}
                    onChange={(val, coords) => {
                      handleStopChange(index, val);
                      if (coords || val) {
                        const updatedCoords = [...stopsCoords];
                        updatedCoords[index] = coords || findCityCoordinates(val);
                        setStopsCoords(updatedCoords);
                      }
                    }}
                    placeholder="Enter stop city (e.g. Salem)..."
                    iconColor="text-purple-600"
                    inputClassName="py-2.5 rounded-xl bg-purple-50/30 border-purple-200"
                  />
                </div>
              ))}

              {/* Destination City */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700 block">Destination City</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMapTarget("drop");
                      setIsMapModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0082fe] hover:text-[#006ed6] hover:underline cursor-pointer group"
                  >
                    <MapPin className="w-3 h-3 text-[#0082fe] group-hover:scale-110 transition-transform" />
                    <span>Choose on Map</span>
                  </button>
                </div>
                <CityAutocompleteInput
                  value={to}
                  onChange={(val, coords, details) => {
                    setTo(val);
                    setDropCoords(coords || (details?.lat && details?.lng ? { lat: details.lat, lng: details.lng } : null) || findCityCoordinates(val));
                    if (details) setDropDetails(details);
                  }}
                  placeholder="Enter destination city..."
                  iconColor="text-amber-600"
                  inputClassName="py-2.5 rounded-xl"
                  required
                />
              </div>
            </>
          )}

          {/* Date & Time: Responsive Grid with Return Date for Round Trip */}
          <div className={`grid grid-cols-1 ${tripType.toLowerCase().includes("round") ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-4`}>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Pickup Date</label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-amber-500 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="date"
                  value={date}
                  min={minDateStr}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:border-amber-500 cursor-pointer bg-slate-50 hover:bg-slate-100/70"
                  required
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Pickup Time</label>
              <TimeSelectDropdown
                value={time}
                onChange={setTime}
                availableSlots={availableTimeSlots}
                size="compact"
              />
            </div>

            {tripType.toLowerCase().includes("round") && (
              <div>
                <label className="font-bold text-slate-700 block mb-1">Return Date</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-amber-500 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="date"
                    value={dropDate}
                    min={date || minDateStr}
                    onChange={(e) => setDropDate(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-amber-300 font-semibold text-slate-900 focus:outline-none focus:border-amber-500 cursor-pointer bg-amber-50/30"
                    required
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/"
              onClick={() => onClose()}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 cursor-pointer"
            >
              ← Edit on Full Search Page
            </Link>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl font-black bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 shadow-md shadow-amber-600/20 cursor-pointer"
              >
                <span>Update Cabs</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

        </form>

      </div>

      {isMapModalOpen && (
        <LocationPickerModal
          isOpen={isMapModalOpen}
          onClose={() => setIsMapModalOpen(false)}
          activeTarget={mapTarget}
          pickupValue={from}
          dropValue={to}
          stops={stops}
          allowStops={!isLocal && !isAirport}
          initialPickupCoords={pickupCoords}
          initialDropCoords={dropCoords}
          initialStopsCoords={stopsCoords}
          tripType={tripType.toLowerCase().includes("round") ? "round-trip" : "one-way"}
          onSelect={(selectedLocation, coords, target, allValues, details) => {
            if (allValues) {
              if (allValues.pickup) {
                setFrom(allValues.pickup);
                if (allValues.pickupCoords) setPickupCoords(allValues.pickupCoords);
                if (allValues.pickupDetails) setPickupDetails(allValues.pickupDetails);
              }
              if (allValues.drop && !isLocal) {
                setTo(allValues.drop);
                if (allValues.dropCoords) setDropCoords(allValues.dropCoords);
                if (allValues.dropDetails) setDropDetails(allValues.dropDetails);
              }
              if (Array.isArray(allValues.stops) && !isLocal && !isAirport) {
                setStops(allValues.stops);
                if (allValues.stopsCoords) {
                  const arr = Array.isArray(allValues.stopsCoords)
                    ? allValues.stopsCoords
                    : allValues.stops.map((_, i) => allValues.stopsCoords[i] || null);
                  setStopsCoords(arr);
                }
              }
            } else if (target === "drop" && !isLocal) {
              setTo(selectedLocation);
              if (coords) setDropCoords(coords);
              if (details) setDropDetails(details);
            } else if (typeof target === "string" && target.startsWith("stop-")) {
              const idx = parseInt(target.replace("stop-", ""), 10);
              if (idx >= 0) {
                handleStopChange(idx, selectedLocation);
                if (coords) {
                  const updatedCoords = [...stopsCoords];
                  updatedCoords[idx] = coords;
                  setStopsCoords(updatedCoords);
                }
              }
            } else {
              setFrom(selectedLocation);
              if (coords) setPickupCoords(coords);
              if (details) setPickupDetails(details);
            }
          }}
          onSelectPickup={(selectedLocation, coords, details) => {
            setTimeout(() => {
              setFrom(selectedLocation);
              if (coords) setPickupCoords(coords);
              if (details) setPickupDetails(details);
            }, 0);
          }}
          onSelectDrop={(selectedLocation, coords, details) => {
            if (isLocal) return;
            setTimeout(() => {
              setTo(selectedLocation);
              if (coords) setDropCoords(coords);
              if (details) setDropDetails(details);
            }, 0);
          }}
          onSelectStops={(newStops) => {
            if (isLocal || isAirport) return;
            setTimeout(() => {
              setStops(newStops);
            }, 0);
          }}
        />
      )}
    </div>
  );
}
