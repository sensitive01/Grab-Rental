"use client";

import { useState, useEffect, useMemo } from "react";
import { adminApi } from "@/lib/adminApi";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Toast } from "@/components/ui/Toast";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadingAnimation } from "@/components/ui/LoadingAnimation";
import { formatINR } from "@/lib/utils";
import { ALL_INDIAN_CITIES, CITY_TO_STATE } from "@/lib/indianCities";
import {
  PlusCircle,
  Search,
  Edit3,
  Trash2,
  Copy,
  ArrowRight,
  ArrowLeftRight,
  Navigation,
  Power,
} from "lucide-react";

const VEHICLE_CATEGORIES = [
  "Hatchback",
  "Sedan",
  "SUV",
  "Innova",
  "Innova Crysta",
  "Tempo Traveller",
  "Bus",
];

const FUEL_TYPES = ["Petrol", "Diesel", "CNG", "Petrol + CNG", "Electric"];
const SEATING_OPTIONS = ["4", "6", "7", "8", "10", "12", "17", "20+"];

const INITIAL_FORM = {
  id: null,
  fromCity: "",
  toCity: "",
  bidirectional: true,
  pricingType: "REGULAR",
  category: "Sedan",
  fuelType: "Diesel",
  seatingCapacity: "4",
  customerFare: "",
  vendorPercentage: "75",
  vendorFare: "",
  includedKm: "350",
  extraKmRate: "14",
  vendorExtraKmRate: "11",
  discountPercentage: "0",
  seasonName: "",
  startDate: "",
  endDate: "",
};

export default function OneWayRoutePricingPage() {
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterType, setFilterType] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
  };

  const fetchRoutes = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getOneWayRoutes();
      setRoutes(Array.isArray(data) ? data : []);
    } catch {
      showToast("Failed to load one-way route tariffs", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const data = await adminApi.getOneWayRoutes();
        if (!cancelled) {
          setRoutes(Array.isArray(data) ? data : []);
        }
      } catch {
        if (!cancelled) {
          showToast("Failed to load one-way route tariffs", "error");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRoutes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return routes.filter((r) => {
      if (filterCategory && (r.category || "").toLowerCase() !== filterCategory.toLowerCase()) {
        return false;
      }
      if (filterType && (r.pricingType || "").toUpperCase() !== filterType.toUpperCase()) {
        return false;
      }
      if (!q) return true;
      return (
        (r.fromCity || "").toLowerCase().includes(q) ||
        (r.toCity || "").toLowerCase().includes(q) ||
        (r.category || "").toLowerCase().includes(q) ||
        (r.fuelType || "").toLowerCase().includes(q)
      );
    });
  }, [routes, searchTerm, filterCategory, filterType]);

  const openCreateModal = () => {
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEditModal = (item, isClone = false) => {
    const cFare = Number(item.customerFare || 0);
    const vFare = Number(item.vendorFare || 0);
    const computedPct = item.vendorPercentage != null
      ? String(item.vendorPercentage)
      : (cFare > 0 && vFare > 0 ? String(Math.round((vFare / cFare) * 100)) : "75");

    setForm({
      id: isClone ? null : item.id,
      fromCity: item.fromCity || "",
      toCity: item.toCity || "",
      bidirectional: Boolean(item.bidirectional),
      pricingType: item.pricingType || "REGULAR",
      category: item.category || "Sedan",
      fuelType: item.fuelType && item.fuelType !== "ALL" ? item.fuelType : "Diesel",
      seatingCapacity: item.seatingCapacity && item.seatingCapacity !== "ALL" ? String(item.seatingCapacity) : "4",
      customerFare: item.customerFare != null ? String(item.customerFare) : "",
      vendorPercentage: computedPct,
      vendorFare: item.vendorFare != null ? String(item.vendorFare) : "",
      includedKm: item.includedKm != null ? String(item.includedKm) : "350",
      extraKmRate: item.extraKmRate != null ? String(item.extraKmRate) : "14",
      vendorExtraKmRate: item.vendorExtraKmRate != null ? String(item.vendorExtraKmRate) : "11",
      discountPercentage: item.discountPercentage != null ? String(item.discountPercentage) : "0",
      seasonName: item.seasonName || "",
      startDate: item.startDate || "",
      endDate: item.endDate || "",
    });
    setModalOpen(true);
  };

  const getNetCustomerFare = (cFareVal, discVal) => {
    const cNum = Number(cFareVal || 0);
    const dNum = Math.max(0, Math.min(80, Number(discVal || 0)));
    if (Number.isNaN(cNum) || cNum <= 0) return 0;
    return Math.round(cNum * (1 - dNum / 100));
  };

  const netCustomerFare = getNetCustomerFare(form.customerFare, form.discountPercentage);
  const discountAmount = Math.max(0, Math.round(Number(form.customerFare || 0)) - netCustomerFare);

  const handleCustomerFareChange = (val) => {
    const netFare = getNetCustomerFare(val, form.discountPercentage);
    const pctNum = Number(form.vendorPercentage);
    const nextVendorFare = val && netFare > 0 && !Number.isNaN(pctNum) && pctNum >= 0
      ? String(Math.round((netFare * pctNum) / 100))
      : form.vendorFare;
    setForm({ ...form, customerFare: val, vendorFare: nextVendorFare });
  };

  const handleDiscountPercentageChange = (val) => {
    const netFare = getNetCustomerFare(form.customerFare, val);
    const pctNum = Number(form.vendorPercentage);
    const nextVendorFare = form.customerFare && netFare > 0 && !Number.isNaN(pctNum) && pctNum >= 0
      ? String(Math.round((netFare * pctNum) / 100))
      : form.vendorFare;
    setForm({ ...form, discountPercentage: val, vendorFare: nextVendorFare });
  };

  const handleVendorPercentageChange = (val) => {
    const netFare = getNetCustomerFare(form.customerFare, form.discountPercentage);
    const pctNum = Number(val);
    const nextVendorFare = netFare > 0 && val !== "" && !Number.isNaN(pctNum)
      ? String(Math.round((netFare * pctNum) / 100))
      : form.vendorFare;
    setForm({ ...form, vendorPercentage: val, vendorFare: nextVendorFare });
  };

  const handleVendorFareChange = (val) => {
    const netFare = getNetCustomerFare(form.customerFare, form.discountPercentage);
    const vNum = Number(val);
    const nextPct = val && netFare > 0 && !Number.isNaN(vNum)
      ? String(Number(((vNum / netFare) * 100).toFixed(1)))
      : form.vendorPercentage;
    setForm({ ...form, vendorFare: val, vendorPercentage: nextPct });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.fromCity.trim() || !form.toCity.trim()) {
      showToast("Origin and destination cities are required", "error");
      return;
    }
    if (!form.fuelType || !form.seatingCapacity) {
      showToast("Please select Fuel Type and Seating Capacity", "error");
      return;
    }
    if (!form.customerFare || Number(form.customerFare) <= 0 || !form.vendorFare || Number(form.vendorFare) <= 0) {
      showToast("Customer fare and Vendor fare must be greater than 0", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        id: form.id || null,
        fromCity: form.fromCity.trim(),
        fromState: CITY_TO_STATE[form.fromCity.trim().toLowerCase()] || null,
        toCity: form.toCity.trim(),
        toState: CITY_TO_STATE[form.toCity.trim().toLowerCase()] || null,
        bidirectional: Boolean(form.bidirectional),
        pricingType: form.pricingType || "REGULAR",
        category: form.category,
        modelName: "ALL",
        fuelType: form.fuelType,
        seatingCapacity: form.seatingCapacity,
        customerFare: Number(form.customerFare),
        vendorPercentage: form.vendorPercentage !== "" ? Number(form.vendorPercentage) : null,
        vendorFare: Number(form.vendorFare),
        includedKm: Number(form.includedKm) || 350,
        extraKmRate: Number(form.extraKmRate) || 14,
        vendorExtraKmRate: Number(form.vendorExtraKmRate) || 0,
        discountPercentage: Number(form.discountPercentage) || 0,
        seasonName: form.pricingType === "SEASONAL" ? form.seasonName.trim() || null : null,
        startDate: form.pricingType === "SEASONAL" && form.startDate ? form.startDate : null,
        endDate: form.pricingType === "SEASONAL" && form.endDate ? form.endDate : null,
        status: "ACTIVE",
      };

      await adminApi.saveOneWayRoute(payload);
      showToast(form.id ? "One-way route updated successfully" : "One-way route created successfully");
      setModalOpen(false);
      await fetchRoutes();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to save one-way route", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item) => {
    const isCurrentlyActive = (item.status || "ACTIVE").toUpperCase() === "ACTIVE";
    const nextStatus = isCurrentlyActive ? "INACTIVE" : "ACTIVE";
    try {
      await adminApi.toggleOneWayRouteStatus(item.id, nextStatus);
      setRoutes((prev) => prev.map((r) => (r.id === item.id ? { ...r, status: nextStatus } : r)));
      showToast(isCurrentlyActive ? "Route disabled" : "Route enabled");
    } catch {
      showToast("Failed to update route status", "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminApi.deleteOneWayRoute(deleteTarget.id);
      showToast("One-way route deleted");
      setDeleteTarget(null);
      await fetchRoutes();
    } catch {
      showToast("Failed to delete route", "error");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 space-y-6">
      <PageHeader
        title="One-Way Route Pricing"
        subtitle="Set category-wise fixed city-to-city fares for One-Way Outstation trips (e.g. Bangalore → Chennai). Unconfigured routes automatically fall back to Pricing Matrix per-km rates."
        actions={
          <Button onClick={openCreateModal} className="inline-flex items-center gap-2">
            <PlusCircle className="w-4 h-4" />
            <span>Add Route Price</span>
          </Button>
        }
      />

      <Card className="bg-white border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search city, category, fuel..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="">All Categories</option>
            {VEHICLE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="">All Pricing Types</option>
            <option value="REGULAR">Regular</option>
            <option value="SEASONAL">Seasonal</option>
          </select>
        </div>
      </Card>

      <Card className="bg-white border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center">
            <LoadingAnimation />
          </div>
        ) : filteredRoutes.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <Navigation className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No one-way route prices configured yet</p>
            <p className="text-xs text-slate-500">Click &quot;Add Route Price&quot; to set fixed fares for corridors like Bangalore → Chennai.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4">Category &amp; Fuel</th>
                  <th className="py-3 px-4">Customer Fare</th>
                  <th className="py-3 px-4">Vendor Fare</th>
                  <th className="py-3 px-4">KM Limit &amp; Extra</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRoutes.map((item) => {
                  const pctDisplay = item.vendorPercentage != null
                    ? Number(item.vendorPercentage)
                    : (Number(item.customerFare) > 0
                      ? Math.round((Number(item.vendorFare) / Number(item.customerFare)) * 100)
                      : null);
                  const isDisabled = (item.status || "ACTIVE").toUpperCase() !== "ACTIVE";
                  return (
                    <tr key={item.id} className={`hover:bg-slate-50/70 transition-colors ${isDisabled ? "opacity-60 bg-slate-50/50" : ""}`}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <span>{item.fromCity}</span>
                          {item.bidirectional ? (
                            <ArrowLeftRight className="w-3.5 h-3.5 text-sky-600" title="Bidirectional" />
                          ) : (
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span>{item.toCity}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                          <span>{item.bidirectional ? "Both directions" : "One direction only"}</span>
                          {isDisabled && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold">
                              Disabled
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">{item.category}</p>
                        <p className="text-xs text-slate-500">
                          {item.fuelType} • {item.seatingCapacity} Seats
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900">{formatINR(item.customerFare)}</span>
                        {Number(item.discountPercentage) > 0 && (
                          <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {item.discountPercentage}% OFF
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-700">{formatINR(item.vendorFare)}</span>
                        {pctDisplay != null && (
                          <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {pctDisplay}%
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{item.includedKm} km included</div>
                        <div className="text-slate-500">Extra: ₹{item.extraKmRate}/km</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2 py-0.5 text-[11px] font-bold rounded-full ${
                          item.pricingType === "SEASONAL"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-slate-100 text-slate-700"
                        }`}>
                          {item.pricingType === "SEASONAL" ? (item.seasonName || "SEASONAL") : "REGULAR"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleToggleStatus(item)}
                            title={isDisabled ? "Enable route" : "Disable route"}
                            className={`p-1.5 rounded-lg cursor-pointer transition ${
                              isDisabled
                                ? "text-emerald-600 hover:bg-emerald-50"
                                : "text-amber-600 hover:bg-amber-50"
                            }`}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEditModal(item, true)}
                            title="Clone route"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEditModal(item, false)}
                            title="Edit route"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(item)}
                            title="Delete route"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? "Edit One-Way Route Price" : "Add One-Way Route Price"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Origin City *</label>
              <select
                required
                value={form.fromCity}
                onChange={(e) => setForm({ ...form, fromCity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select Origin City</option>
                {ALL_INDIAN_CITIES.map((city) => (
                  <option key={city} value={city}>{city}</option>
                ))}
                {form.fromCity && !ALL_INDIAN_CITIES.includes(form.fromCity) && (
                  <option value={form.fromCity}>{form.fromCity}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Destination City *</label>
              <select
                required
                value={form.toCity}
                onChange={(e) => setForm({ ...form, toCity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select Destination City</option>
                {ALL_INDIAN_CITIES.map((city) => (
                  <option key={city} value={city}>{city}</option>
                ))}
                {form.toCity && !ALL_INDIAN_CITIES.includes(form.toCity) && (
                  <option value={form.toCity}>{form.toCity}</option>
                )}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.bidirectional}
              onChange={(e) => setForm({ ...form, bidirectional: e.target.checked })}
              className="rounded border-slate-300"
            />
            <span>Apply same fixed price for reverse direction too (e.g. Chennai → Bangalore)</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {VEHICLE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Fuel Type *</label>
              <select
                required
                value={form.fuelType}
                onChange={(e) => setForm({ ...form, fuelType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {FUEL_TYPES.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Seating *</label>
              <select
                required
                value={form.seatingCapacity}
                onChange={(e) => setForm({ ...form, seatingCapacity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {SEATING_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Customer Fare (₹) *</label>
              <input
                type="number"
                min="1"
                required
                value={form.customerFare}
                onChange={(e) => handleCustomerFareChange(e.target.value)}
                placeholder="4999"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Discount (%)</label>
              <input
                type="number"
                min="0"
                max="80"
                value={form.discountPercentage}
                onChange={(e) => handleDiscountPercentageChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">After Discount (₹)</label>
              <input
                type="text"
                readOnly
                value={netCustomerFare > 0 ? netCustomerFare : ""}
                placeholder="0"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 font-bold text-[#003c80]"
              />
              {discountAmount > 0 && (
                <p className="text-[11px] font-semibold text-emerald-600 mt-1">
                  Discount: -₹{discountAmount.toLocaleString("en-IN")}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Vendor % *</label>
              <input
                type="number"
                min="1"
                max="100"
                step="0.1"
                required
                value={form.vendorPercentage}
                onChange={(e) => handleVendorPercentageChange(e.target.value)}
                placeholder="75"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Vendor Fare (₹) *</label>
              <input
                type="number"
                min="1"
                required
                value={form.vendorFare}
                onChange={(e) => handleVendorFareChange(e.target.value)}
                placeholder="3749"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Included KM *</label>
              <input
                type="number"
                min="1"
                required
                value={form.includedKm}
                onChange={(e) => setForm({ ...form, includedKm: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Extra KM Rate (₹) *</label>
              <input
                type="number"
                min="1"
                required
                value={form.extraKmRate}
                onChange={(e) => setForm({ ...form, extraKmRate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Vendor Extra KM (₹)</label>
              <input
                type="number"
                min="0"
                value={form.vendorExtraKmRate}
                onChange={(e) => setForm({ ...form, vendorExtraKmRate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Pricing Type</label>
            <select
              value={form.pricingType}
              onChange={(e) => setForm({ ...form, pricingType: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="REGULAR">REGULAR</option>
              <option value="SEASONAL">SEASONAL</option>
            </select>
          </div>

          {form.pricingType === "SEASONAL" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Season Name</label>
                <input
                  type="text"
                  value={form.seasonName}
                  onChange={(e) => setForm({ ...form, seasonName: e.target.value })}
                  placeholder="Diwali / Weekend"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : form.id ? "Update Route" : "Save Route"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete One-Way Route Price"
        message={deleteTarget ? `Delete fixed route fare for ${deleteTarget.fromCity} → ${deleteTarget.toCity} (${deleteTarget.category})?` : ""}
        confirmText="Delete"
      />

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
