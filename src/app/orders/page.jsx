"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, ExternalLink, ImagePlus, Layers, Minus, Plus, Printer, Shield, Sparkles, Trash2 } from "lucide-react";
import TurnstileWidget, { getTurnstileSiteKey } from "@/components/TurnstileWidget";
import "./doom.css";
import {
  DOOM_SPECIAL_PRODUCT,
  calculateDoomSpecialTotal,
  isDoomSpecialEnabled,
  normalizeDoomQuantity,
  validateAndNormalizeEmail,
  validateAndNormalizeIndianMobile,
  validateDoomSpecialForm,
} from "@/lib/doomSpecial.mjs";
import {
  ENGRAVING_UNIT_PRICE,
  MAX_ENGRAVING_IMAGES,
  calculateEngravingTotals,
  isValidHttpUrl,
  normalizeEngravingQuantity,
  validateEngravingFile,
} from "@/lib/engravingOrder.mjs";
import {
  CUSTOM_SIZING_LABEL,
  DEFAULT_SIZING_LABEL,
  MAX_MODEL_HEIGHT_CM,
  MAX_MODEL_HEIGHT_MM,
  SIZING_MODES,
  build3DPrintingOrderPayload,
  validate3DPrintingSizing,
} from "@/lib/fabricationOrderSizing.mjs";

const INITIAL_FORM = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  serviceType: "3d_printing",
  modelName: "",
  modelUrl: "",
  sizingMode: SIZING_MODES.DEFAULT,
  modelHeightCm: "",
  colourCount: 1,
  selectedColours: [],
  modelNotes: "",
  additionalInstructions: "",
};

export default function OrdersPage() {
  const doomEnabled = isDoomSpecialEnabled();
  const [doomMode, setDoomMode] = useState(false);
  const [doomForm, setDoomForm] = useState({ customerName: "", customerPhone: "", customerEmail: "", quantity: 1 });
  const [doomSubmitting, setDoomSubmitting] = useState(false);
  const [doomError, setDoomError] = useState("");
  const [doomConfirmation, setDoomConfirmation] = useState(null);
  const [doomHoneypot, setDoomHoneypot] = useState("");
  const [doomTurnstileToken, setDoomTurnstileToken] = useState("");
  const [doomTurnstileReset, setDoomTurnstileReset] = useState(0);
  const doomSummary = calculateDoomSpecialTotal(doomForm.quantity);

  const [form, setForm] = useState(INITIAL_FORM);
  const [availableColours, setAvailableColours] = useState([]);
  const [coloursLoading, setColoursLoading] = useState(true);
  const [engravingImages, setEngravingImages] = useState([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [orderHoneypot, setOrderHoneypot] = useState("");
  const [orderTurnstileToken, setOrderTurnstileToken] = useState("");
  const [orderTurnstileReset, setOrderTurnstileReset] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadColours() {
      setColoursLoading(true);
      try {
        const res = await fetch("/api/fabrication-orders/colours", { cache: "no-store" });
        const payload = await res.json().catch(() => ({}));
        if (!active) return;
        const items = Array.isArray(payload?.data?.items) ? payload.data.items : [];
        setAvailableColours(items);
        if (items.length > 0) {
          setForm((prev) => {
            if (prev.selectedColours.length > 0) return prev;
            return { ...prev, selectedColours: [items[0].name], colourCount: 1 };
          });
        }
      } catch {
        if (active) setAvailableColours([]);
      } finally {
        if (active) setColoursLoading(false);
      }
    }
    loadColours();
    return () => {
      active = false;
    };
  }, []);

  const engravingSummary = calculateEngravingTotals(engravingImages);

  const toggleColour = (colour) => {
    setForm((prev) => {
      const exists = prev.selectedColours.includes(colour);
      const nextColours = exists
        ? prev.selectedColours.filter((c) => c !== colour)
        : [...prev.selectedColours, colour];
      return {
        ...prev,
        selectedColours: nextColours,
        colourCount: Math.max(1, nextColours.length),
      };
    });
  };

  const handleEngravingFileUpload = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;

    setUploadError("");
    if (engravingImages.length + files.length > MAX_ENGRAVING_IMAGES) {
      setUploadError(`You can upload up to ${MAX_ENGRAVING_IMAGES} engraving images per order.`);
      return;
    }

    for (const file of files) {
      const validationMsg = validateEngravingFile(file);
      if (validationMsg) {
        setUploadError(validationMsg);
        return;
      }
    }

    setUploadingCount(files.length);
    const failedMessages = [];

    for (const file of files) {
      try {
        const signRes = await fetch("/api/fabrication-orders/upload-sign", {
          method: "POST",
          cache: "no-store",
        });
        const signData = await signRes.json().catch(() => null);
        if (!signRes.ok || !signData?.signature) {
          throw new Error(signData?.message || "Could not initialize image upload.");
        }

        const body = new FormData();
        body.append("file", file);
        body.append("api_key", signData.apiKey);
        body.append("timestamp", String(signData.timestamp));
        body.append("signature", signData.signature);
        body.append("folder", signData.folder);
        if (signData.allowedFormats) {
          body.append("allowed_formats", signData.allowedFormats);
        }

        const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${signData.cloudName}/image/upload`, {
          method: "POST",
          body,
        });
        const uploadData = await uploadRes.json().catch(() => null);
        if (!uploadRes.ok || !uploadData?.secure_url) {
          throw new Error(uploadData?.error?.message || `Failed to upload ${file.name}.`);
        }

        setEngravingImages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            imageUrl: uploadData.secure_url,
            fileName: file.name,
            quantity: 1,
          },
        ]);
      } catch (err) {
        failedMessages.push(err instanceof Error ? err.message : `Failed to upload ${file.name}.`);
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }

    if (failedMessages.length > 0) {
      setUploadError(failedMessages.join(" "));
    }
  };

  const updateEngravingQuantity = (id, rawValue) => {
    const parsed = parseInt(rawValue, 10);
    const safeQty = Number.isNaN(parsed) ? 1 : normalizeEngravingQuantity(parsed);
    setEngravingImages((prev) =>
      prev.map((item) => (item.id === id ? { ...item, quantity: safeQty } : item))
    );
  };

  const removeEngravingImage = (id) => {
    setEngravingImages((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDoomSubmit = async (event) => {
    event.preventDefault();
    if (doomSubmitting) return;
    setDoomError("");

    const validationError = validateDoomSpecialForm(doomForm);
    if (validationError) {
      setDoomError(validationError);
      return;
    }
    if (doomHoneypot) {
      setDoomError("Invalid submission detected.");
      return;
    }
    if (getTurnstileSiteKey() && !doomTurnstileToken) {
      setDoomError("Please complete the human verification challenge.");
      return;
    }

    const normalizedPhone = validateAndNormalizeIndianMobile(doomForm.customerPhone).value;
    const normalizedEmail = validateAndNormalizeEmail(doomForm.customerEmail).value;

    setDoomSubmitting(true);
    try {
      const response = await fetch("/api/fabrication-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: doomForm.customerName.trim(),
          customerPhone: normalizedPhone,
          customerEmail: normalizedEmail,
          quantity: doomSummary.quantity,
          serviceType: DOOM_SPECIAL_PRODUCT.serviceType,
          honeypot: doomHoneypot,
          turnstileToken: doomTurnstileToken,
        }),
      });
      const raw = await response.text();
      let data = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        data = null;
      }
      if (!response.ok || !data?.success) {
        const detail = Array.isArray(data?.error?.details) && data.error.details.length
          ? data.error.details.map((d) => d.msg || d.message).filter(Boolean).join(", ")
          : "";
        throw new Error(detail || data?.message || data?.error?.message || "Could not submit Doom Special order.");
      }
      setDoomConfirmation({ ...data.data, quantity: doomSummary.quantity, totalAmount: doomSummary.total });
      setDoomForm({ customerName: "", customerPhone: "", customerEmail: "", quantity: 1 });
    } catch (err) {
      setDoomError(err instanceof Error ? err.message : "Could not submit order right now.");
    } finally {
      setDoomSubmitting(false);
      setDoomTurnstileReset((n) => n + 1);
      setDoomTurnstileToken("");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || uploadingCount > 0) return;
    setError("");

    const emailCheck = validateAndNormalizeEmail(form.customerEmail);
    if (!emailCheck.valid) {
      setError(emailCheck.error);
      return;
    }

    if (form.serviceType === "3d_printing" && !isValidHttpUrl(form.modelUrl)) {
      setError("Please enter a valid HTTP or HTTPS model URL.");
      return;
    }

    if (form.serviceType === "3d_printing") {
      const sizingCheck = validate3DPrintingSizing({
        sizingMode: form.sizingMode,
        modelHeightCm: form.modelHeightCm,
      });
      if (!sizingCheck.valid) {
        setError(sizingCheck.error);
        return;
      }
    }

    if (form.serviceType === "laser_engraving" && engravingImages.length === 0) {
      setError("Please upload at least one image for laser engraving.");
      return;
    }
    if (orderHoneypot) {
      setError("Invalid submission detected.");
      return;
    }
    if (getTurnstileSiteKey() && !orderTurnstileToken) {
      setError("Please complete the human verification challenge.");
      return;
    }

    setSubmitting(true);

    try {
      const payload =
        form.serviceType === "laser_engraving"
          ? {
              customerName: form.customerName.trim(),
              customerPhone: form.customerPhone.trim(),
              customerEmail: emailCheck.value,
              serviceType: "laser_engraving",
              modelName: form.modelName.trim(),
              engravingImages: engravingImages.map((img) => ({
                imageUrl: img.imageUrl,
                fileName: img.fileName,
                quantity: normalizeEngravingQuantity(img.quantity),
              })),
              modelNotes: form.modelNotes.trim(),
              additionalInstructions: form.additionalInstructions.trim(),
            }
          : { ...build3DPrintingOrderPayload(form), customerEmail: emailCheck.value };

      const response = await fetch("/api/fabrication-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          honeypot: orderHoneypot,
          turnstileToken: orderTurnstileToken,
        }),
      });

      const raw = await response.text();
      let data = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        data = null;
      }

      if (!response.ok || !data?.success) {
        const detail = Array.isArray(data?.error?.details) && data.error.details.length
          ? data.error.details.map((d) => d.msg || d.message).filter(Boolean).join(", ")
          : "";
        throw new Error(detail || data?.message || data?.error?.message || "Could not submit order. Please check your entries.");
      }

      setConfirmation(data.data);
      setForm(INITIAL_FORM);
      setEngravingImages([]);
      setUploadError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit order right now. Please try again.");
    } finally {
      setSubmitting(false);
      setOrderTurnstileReset((n) => n + 1);
      setOrderTurnstileToken("");
    }
  };

  if (doomEnabled && doomMode) {
    return (
      <main className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#030604] via-[#06140c] to-[#030604] px-4 pb-20 pt-24 text-[#e5ece8] transition-colors duration-500 sm:px-8">
        {/* Subtle restrained ambient green light accents */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="doom-ambient-glow absolute -left-24 top-28 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl" />
          <div className="doom-ambient-glow absolute -right-24 top-64 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl" />
          <span className="doom-float-particle absolute left-[18%] top-44 h-1.5 w-1.5 rounded-full bg-emerald-400/60" />
          <span className="doom-float-particle absolute right-[22%] top-80 h-2 w-2 rounded-full bg-emerald-300/40" />
        </div>

        <div className="relative z-10 mx-auto max-w-4xl space-y-8">
          <header className="doom-banner-sweep rounded-xl border border-emerald-500/40 bg-gradient-to-br from-[#0b2517] via-[#07150d] to-[#050a07] p-6 shadow-[0_0_45px_rgba(16,185,129,0.16)] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/45 bg-emerald-950/75 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Limited Promotional Drop</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDoomMode(false);
                  setDoomError("");
                }}
                className="rounded-md border border-[#9aa8a0]/45 bg-black/45 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#d5dfd9] transition hover:border-emerald-400/70 hover:text-white hover:shadow-[0_0_16px_rgba(16,185,129,0.25)]"
              >
                Back to Regular Orders
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- easily replaceable Doom Special brand logo */}
              <img
                src="/brand/newtonbotics-doom-logo.jpg"
                alt="NewtonBotics Doom Special Logo"
                className="h-24 w-24 shrink-0 rounded-xl border border-emerald-500/45 bg-black/70 object-contain p-1 shadow-[0_0_24px_rgba(16,185,129,0.28)] sm:h-28 sm:w-28"
              />
              <div>
                <h1 className="font-space-grotesk text-4xl font-bold tracking-tight text-white sm:text-5xl">
                  Doom&apos;s Special
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-[#b7c4bd]">
                  Reserve the limited-edition Doctor Doom Doomsday Mask fabricated by the NewtonBotics Lab.
                </p>
              </div>
            </div>
          </header>

          <section className="relative grid gap-6 rounded-xl border border-emerald-500/35 bg-[#08170e]/95 p-6 shadow-[0_0_36px_rgba(16,185,129,0.14)] md:grid-cols-5">
            {/* Doom Mask Product Preview */}
            <div className="relative flex flex-col items-center justify-between overflow-hidden rounded-lg border border-emerald-500/40 bg-gradient-to-b from-[#0d2417] via-[#08150e] to-[#040a06] p-4 text-center shadow-[inset_0_0_28px_rgba(16,185,129,0.14)] md:col-span-2">
              <div aria-hidden="true" className="doom-ambient-glow pointer-events-none absolute inset-4 rounded-full bg-emerald-500/10 blur-2xl" />
              <div className="relative z-10 flex h-56 w-full items-center justify-center overflow-hidden rounded-md bg-gradient-to-b from-zinc-100 to-zinc-200/95 p-3 ring-1 ring-emerald-400/30 sm:h-64">
                {/* eslint-disable-next-line @next/next/no-img-element -- Static Doom mask product preview */}
                <img
                  src="/brand/doom-doomsday-mask.webp"
                  alt="Doctor Doom Doomsday Mask metallic silver product preview"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <p className="relative z-10 mt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300/90">
                Product Preview
              </p>
            </div>

            <div className="flex flex-col justify-between space-y-4 md:col-span-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
                  Featured Edition
                </p>
                <h2 className="mt-1 font-space-grotesk text-2xl font-bold text-white">
                  {DOOM_SPECIAL_PRODUCT.name}
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-emerald-500/30 bg-black/40 p-3 shadow-[0_0_16px_rgba(16,185,129,0.08)]">
                    <p className="text-xs text-[#95a69d]">Fixed Price</p>
                    <p className="mt-0.5 text-xl font-bold text-emerald-300">
                      ₹{DOOM_SPECIAL_PRODUCT.unitPrice} <span className="text-xs font-normal text-[#b7c4bd]">per mask</span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-500/30 bg-black/40 p-3 shadow-[0_0_16px_rgba(16,185,129,0.08)]">
                    <p className="text-xs text-[#95a69d]">Estimated Preparation Time</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-lg font-semibold text-white">
                      <Clock className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <span>{DOOM_SPECIAL_PRODUCT.estimatedPrepTime}</span>
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <a
                  href={DOOM_SPECIAL_PRODUCT.modelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border border-emerald-400/45 bg-emerald-950/65 px-4 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-900/75 hover:shadow-[0_0_16px_rgba(16,185,129,0.25)]"
                >
                  <span>View MakerWorld Model</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </section>

          {doomConfirmation ? (
            <section role="status" className="space-y-4 rounded-xl border border-emerald-400/45 bg-emerald-950/45 p-6 shadow-[0_0_25px_rgba(16,185,129,0.16)]">
              <div className="flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                <h2 className="font-space-grotesk text-2xl font-semibold text-white">
                  Doom Special Order Confirmed
                </h2>
              </div>
              <p className="text-sm text-[#d5dfd9]">
                Your order reference is{" "}
                <strong className="font-mono text-emerald-300">{doomConfirmation.orderReference}</strong>{" "}
                ({doomConfirmation.quantity || 1} × ₹{DOOM_SPECIAL_PRODUCT.unitPrice} ={" "}
                <strong>₹{(doomConfirmation.totalAmount ?? DOOM_SPECIAL_PRODUCT.unitPrice).toLocaleString("en-IN")}</strong>).
                Estimated preparation time: <strong>{DOOM_SPECIAL_PRODUCT.estimatedPrepTime}</strong>.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href={`/orders/track?token=${encodeURIComponent(doomConfirmation.trackingToken)}`}
                  className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 hover:shadow-[0_0_16px_rgba(16,185,129,0.35)]"
                >
                  Track Order Status
                </Link>
                <button
                  type="button"
                  onClick={() => setDoomConfirmation(null)}
                  className="rounded-md border border-emerald-400/35 px-4 py-2 text-sm text-[#d5dfd9] hover:bg-emerald-950/60"
                >
                  Place Another Doom Order
                </button>
              </div>
            </section>
          ) : null}

          <section className="rounded-xl border border-emerald-500/35 bg-[#08170e]/95 p-6 shadow-[0_0_30px_rgba(16,185,129,0.1)] sm:p-8">
            <h2 className="font-space-grotesk text-xl font-semibold text-white">
              Quick Reservation
            </h2>
            <p className="mt-1 text-xs text-[#95a69d]">
              No account required. Enter your name, phone number, email address, and mask quantity (₹{DOOM_SPECIAL_PRODUCT.unitPrice} per mask).
            </p>
            {doomError ? (
              <div role="alert" className="mt-4 rounded-md border border-red-400/40 bg-red-950/50 p-3 text-sm text-red-100">
                {doomError}
              </div>
            ) : null}

            <form onSubmit={handleDoomSubmit} className="mt-5 grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#d5dfd9]">
                Customer Name *
                <input
                  required
                  type="text"
                  value={doomForm.customerName}
                  onChange={(e) => setDoomForm({ ...doomForm, customerName: e.target.value })}
                  placeholder="Enter your full name"
                  className="mt-1.5 w-full rounded-md border border-emerald-500/35 bg-[#040906] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400/40"
                />
              </label>

              <label className="block text-sm font-medium text-[#d5dfd9]">
                Phone Number *
                <input
                  required
                  type="tel"
                  value={doomForm.customerPhone}
                  onChange={(e) => setDoomForm({ ...doomForm, customerPhone: e.target.value })}
                  placeholder="+91 9876543210"
                  className="mt-1.5 w-full rounded-md border border-emerald-500/35 bg-[#040906] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400/40"
                />
              </label>

              <label className="block text-sm font-medium text-[#d5dfd9] sm:col-span-2">
                Personal Email Address *
                <input
                  required
                  type="email"
                  value={doomForm.customerEmail}
                  onChange={(e) => setDoomForm({ ...doomForm, customerEmail: e.target.value })}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-md border border-emerald-500/35 bg-[#040906] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400/40"
                />
                <span className="mt-1 block text-xs font-normal text-[#95a69d]">
                  Please enter your personal email address. College email addresses ending in rishihood.edu.in are not supported because our email notifications may not reach them.
                </span>
                {doomForm.customerEmail.trim() && !validateAndNormalizeEmail(doomForm.customerEmail).valid && (
                  <span role="alert" className="mt-1 block text-xs font-medium text-red-300">
                    {validateAndNormalizeEmail(doomForm.customerEmail).error}
                  </span>
                )}
              </label>

              <div className="sm:col-span-2 flex flex-col gap-4 rounded-lg border border-emerald-500/30 bg-black/35 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="block text-sm font-medium text-[#d5dfd9]">Quantity *</span>
                  <span className="text-xs text-[#95a69d]">
                    Min {DOOM_SPECIAL_PRODUCT.minQuantity}, Max {DOOM_SPECIAL_PRODUCT.maxQuantity} masks per order
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 self-start rounded-lg border border-emerald-500/40 bg-[#050d08] p-1 transition hover:border-emerald-400/70 hover:shadow-[0_0_16px_rgba(16,185,129,0.2)] sm:self-auto">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={doomSummary.quantity <= DOOM_SPECIAL_PRODUCT.minQuantity}
                    onClick={() =>
                      setDoomForm((prev) => ({
                        ...prev,
                        quantity: normalizeDoomQuantity(prev.quantity - 1),
                      }))
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-950/80 text-emerald-200 transition hover:bg-emerald-800/80 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span
                    data-testid="doom-quantity-value"
                    className="min-w-[2.5rem] text-center font-mono text-base font-bold text-white"
                  >
                    {doomSummary.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={doomSummary.quantity >= DOOM_SPECIAL_PRODUCT.maxQuantity}
                    onClick={() =>
                      setDoomForm((prev) => ({
                        ...prev,
                        quantity: normalizeDoomQuantity(prev.quantity + 1),
                      }))
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-950/80 text-emerald-200 transition hover:bg-emerald-800/80 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2 grid gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-4 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#95a69d]">Unit Price</p>
                  <p className="font-semibold text-white">₹{doomSummary.unitPrice}</p>
                </div>
                <div>
                  <p className="text-xs text-[#95a69d]">Quantity Selected</p>
                  <p className="font-semibold text-white">{doomSummary.quantity}</p>
                </div>
                <div>
                  <p className="text-xs text-[#95a69d]">Total Amount</p>
                  <p className="text-lg font-bold text-emerald-300">
                    ₹{doomSummary.total.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>

              <div className="sm:col-span-2 space-y-3">
                <input
                  type="text"
                  name="honeypot"
                  value={doomHoneypot}
                  onChange={(e) => setDoomHoneypot(e.target.value)}
                  className="hidden"
                  autoComplete="off"
                  tabIndex={-1}
                  aria-hidden="true"
                />
                <TurnstileWidget
                  onToken={setDoomTurnstileToken}
                  resetSignal={doomTurnstileReset}
                  theme="dark"
                />
                <p className="rounded-md border border-emerald-500/25 bg-emerald-950/50 px-3 py-2 text-xs text-[#9ecbb5]">
                  Note: Unpaid orders are automatically expired and removed 30 days after creation.
                </p>
                <button
                  type="submit"
                  disabled={doomSubmitting}
                  className="rounded-md bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_0_22px_rgba(16,185,129,0.28)] transition hover:bg-emerald-500 hover:shadow-[0_0_28px_rgba(16,185,129,0.45)] disabled:opacity-50"
                >
                  {doomSubmitting
                    ? "Submitting..."
                    : `Order ${doomSummary.quantity} ${doomSummary.quantity === 1 ? "Mask" : "Masks"} (₹${doomSummary.total.toLocaleString("en-IN")})`}
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0e1013] px-4 pb-20 pt-24 text-white transition-colors duration-500 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-10">
        {doomEnabled ? (
          <div className="doom-banner-sweep flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/40 bg-gradient-to-r from-[#07180e] via-[#0c2617] to-[#08120c] px-5 py-4 shadow-[0_0_28px_rgba(16,185,129,0.16)]">
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element -- Doom Special promotional logo */}
              <img
                src="/brand/newtonbotics-doom-logo.jpg"
                alt="NewtonBotics Doom Special"
                className="h-12 w-12 shrink-0 rounded-lg border border-emerald-500/40 bg-black/60 object-contain p-0.5"
              />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
                  LIMITED EDITION DROP
                </p>
                <p className="mt-0.5 text-sm font-medium text-white">
                  {DOOM_SPECIAL_PRODUCT.name}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDoomMode(true);
                setError("");
              }}
              className="inline-flex items-center gap-2 rounded-md border border-emerald-400/55 bg-emerald-700/85 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-600 hover:shadow-[0_0_20px_rgba(16,185,129,0.35)]"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>Enter Doom&apos;s Special</span>
            </button>
          </div>
        ) : null}

        <header className="border-b border-white/10 pb-8">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#ff6257]">
            NewtonBotics / Fabrication Lab
          </p>
          <h1 className="font-space-grotesk text-4xl font-bold tracking-tight sm:text-5xl">
            3D Printing &amp; Laser Engraving
          </h1>
          <p className="mt-3 max-w-2xl text-white/70">
            Submit your 3D model or laser engraving designs without creating an account. Our lab team will review your
            order, confirm the quotation, and email you a secure payment &amp; tracking link.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href="/orders/track"
              className="inline-flex items-center gap-2 rounded-md border border-white/20 px-4 py-2.5 text-sm font-medium text-white/90 transition hover:bg-white/10"
            >
              <span>Track Existing Order</span>
            </Link>
          </div>
        </header>

        {confirmation ? (
          <section role="status" className="space-y-4 rounded-lg border border-emerald-400/30 bg-emerald-950/30 p-6">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              <h2 className="font-space-grotesk text-2xl font-semibold text-white">Order Submitted Successfully</h2>
            </div>
            <p className="text-sm text-white/80">
              Your order reference is <strong className="font-mono text-white">{confirmation.orderReference}</strong>.
              Save your tracking link below:
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/orders/track?token=${encodeURIComponent(confirmation.trackingToken)}`}
                className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Track Order Status
              </Link>
              <button
                type="button"
                onClick={() => setConfirmation(null)}
                className="rounded-md border border-white/20 px-4 py-2 text-sm text-white/85 hover:bg-white/10"
              >
                Submit Another Order
              </button>
            </div>
          </section>
        ) : null}

        <section className="rounded-lg border border-white/10 bg-[#15181d] p-6 sm:p-8">
          <h2 className="mb-6 font-space-grotesk text-2xl font-semibold">Submit an Order</h2>
          {error ? (
            <div role="alert" className="mb-6 rounded-md border border-red-400/40 bg-red-950/40 p-4 text-sm text-red-100">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="grid gap-5 md:grid-cols-2">
            <label className="block text-sm font-medium text-white/85">
              Full name *
              <input
                required
                type="text"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
              />
            </label>

            <label className="block text-sm font-medium text-white/85">
              Mobile number *
              <input
                required
                type="tel"
                value={form.customerPhone}
                onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                placeholder="+91 9876543210"
                className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
              />
            </label>

            <label className="block text-sm font-medium text-white/85">
              Personal Email Address *
              <input
                required
                type="email"
                value={form.customerEmail}
                onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
              />
              <span className="mt-1 block text-xs font-normal text-white/60">
                Please enter your personal email address. College email addresses ending in rishihood.edu.in are not supported because our email notifications may not reach them.
              </span>
              {form.customerEmail.trim() && !validateAndNormalizeEmail(form.customerEmail).valid && (
                <span role="alert" className="mt-1 block text-xs font-medium text-red-300">
                  {validateAndNormalizeEmail(form.customerEmail).error}
                </span>
              )}
            </label>

            <label className="block text-sm font-medium text-white/85">
              Service *
              <select
                value={form.serviceType}
                onChange={(e) => {
                  setError("");
                  setForm({ ...form, serviceType: e.target.value });
                }}
                className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
              >
                <option value="3d_printing">3D Printing</option>
                <option value="laser_engraving">Laser Engraving (₹80 per item)</option>
              </select>
            </label>

            {form.serviceType === "3d_printing" ? (
              <>
                <label className="block text-sm font-medium text-white/85">
                  Model name *
                  <input
                    required
                    type="text"
                    value={form.modelName}
                    onChange={(e) => setForm({ ...form, modelName: e.target.value })}
                    placeholder="e.g., Articulated Dragon"
                    className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
                  />
                </label>

                <div className="block text-sm font-medium text-white/85">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="model-url-input">Model URL *</label>
                    <a
                      href="https://makerworld.com/en"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#ff6257] px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-[#e55349]"
                    >
                      <span>Browse Models on MakerWorld</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                  <input
                    id="model-url-input"
                    required
                    type="url"
                    value={form.modelUrl}
                    onChange={(e) => setForm({ ...form, modelUrl: e.target.value })}
                    placeholder="Paste your MakerWorld model link here"
                    className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="md:col-span-2 space-y-3">
                  <span className="block text-sm font-medium text-white/85">Model Size Option *</span>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          sizingMode: SIZING_MODES.DEFAULT,
                          modelHeightCm: "",
                        })
                      }
                      className={`rounded-md border p-3 text-left text-sm transition ${
                        form.sizingMode === SIZING_MODES.DEFAULT
                          ? "border-[#ff6257] bg-[#ff6257]/15 text-white"
                          : "border-white/15 bg-[#0e1013] text-white/75 hover:border-white/30"
                      }`}
                    >
                      <div className="font-semibold">{DEFAULT_SIZING_LABEL}</div>
                      <p className="mt-1 text-xs text-white/60">
                        Uses the uploaded model&apos;s original dimensions without scaling (max height {MAX_MODEL_HEIGHT_CM} cm / {MAX_MODEL_HEIGHT_MM} mm).
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, sizingMode: SIZING_MODES.CUSTOM })}
                      className={`rounded-md border p-3 text-left text-sm transition ${
                        form.sizingMode === SIZING_MODES.CUSTOM
                          ? "border-[#ff6257] bg-[#ff6257]/15 text-white"
                          : "border-white/15 bg-[#0e1013] text-white/75 hover:border-white/30"
                      }`}
                    >
                      <div className="font-semibold">{CUSTOM_SIZING_LABEL}</div>
                      <p className="mt-1 text-xs text-white/60">
                        Enter a custom height up to {MAX_MODEL_HEIGHT_CM} cm ({MAX_MODEL_HEIGHT_MM} mm). Width and depth scale proportionally.
                      </p>
                    </button>
                  </div>
                </div>

                {form.sizingMode === SIZING_MODES.CUSTOM ? (
                  <label className="block text-sm font-medium text-white/85">
                    Custom model height in cm *
                    <input
                      required
                      type="number"
                      min="0.1"
                      max={MAX_MODEL_HEIGHT_CM}
                      step="0.1"
                      value={form.modelHeightCm}
                      onChange={(e) => setForm({ ...form, modelHeightCm: e.target.value })}
                      placeholder={`e.g., 12.5 (max ${MAX_MODEL_HEIGHT_CM} cm)`}
                      className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
                    />
                    <span className="mt-1 block text-xs text-white/55">
                      Width and depth are automatically scaled proportionally to preserve original model proportions.
                    </span>
                  </label>
                ) : null}

                <label className="block text-sm font-medium text-white/85">
                  Number of colours required
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={form.colourCount}
                    onChange={(e) => setForm({ ...form, colourCount: Math.max(1, Number(e.target.value || 1)) })}
                    className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
                  />
                </label>

                <div className="md:col-span-2">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-white/85">
                    <Layers className="h-4 w-4 text-[#ff8076]" aria-hidden="true" />
                    <span>Select print colours</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {coloursLoading ? (
                      <span className="text-xs text-white/60">Loading available colours...</span>
                    ) : availableColours.length === 0 ? (
                      <span className="text-xs text-amber-300">
                        No active filament colours are currently configured. Please contact the lab team or describe your colour preference in the notes below.
                      </span>
                    ) : (
                      availableColours.map((colourObj) => {
                        const colourName = colourObj.name;
                        const active = form.selectedColours.includes(colourName);
                        return (
                          <button
                            key={colourObj._id || colourName}
                            type="button"
                            onClick={() => toggleColour(colourName)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                              active
                                ? "border-[#ff6257] bg-[#ff6257]/20 text-white"
                                : "border-white/20 bg-[#0e1013] text-white/70 hover:border-white/40"
                            }`}
                          >
                            {colourObj.hexCode ? (
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-white/30"
                                style={{ backgroundColor: colourObj.hexCode }}
                                aria-hidden="true"
                              />
                            ) : null}
                            <span>{colourName}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                <label className="block text-sm font-medium text-white/85 md:col-span-2">
                  Order title / project name (optional)
                  <input
                    type="text"
                    value={form.modelName}
                    onChange={(e) => setForm({ ...form, modelName: e.target.value })}
                    placeholder="e.g., Club Keychains & Badges"
                    className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
                  />
                </label>

                <div className="space-y-4 rounded-lg border border-white/15 bg-[#0e1013] p-5 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Upload Engraving Images *</h3>
                      <p className="text-xs text-white/60">
                        Upload multiple images (PNG, JPG, WEBP, GIF, SVG · max 10 MB each). Each item costs ₹{ENGRAVING_UNIT_PRICE}.
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/20">
                      <ImagePlus className="h-4 w-4 text-[#ff8076]" aria-hidden="true" />
                      <span>{uploadingCount > 0 ? `Uploading (${uploadingCount} remaining)...` : "Select Images"}</span>
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                        onChange={handleEngravingFileUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {uploadError ? (
                    <p role="alert" className="rounded border border-red-400/40 bg-red-950/40 px-3 py-2 text-xs text-red-100">
                      {uploadError}
                    </p>
                  ) : null}

                  {engravingSummary.items.length > 0 ? (
                    <div className="space-y-3">
                      <div className="divide-y divide-white/10 rounded-md border border-white/10 bg-[#15181d]">
                        {engravingSummary.items.map((item) => (
                          <div key={item.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-3">
                              {/* eslint-disable-next-line @next/next/no-img-element -- customer-uploaded Cloudinary preview */}
                              <img
                                src={item.imageUrl}
                                alt={item.fileName}
                                className="h-16 w-16 shrink-0 rounded border border-white/15 bg-black/40 object-cover"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-white">{item.fileName}</p>
                                <p className="text-xs text-white/55">₹{ENGRAVING_UNIT_PRICE} per item</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-2 text-xs text-white/75">
                                <span>Qty</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="1000"
                                  aria-label={`Quantity for ${item.fileName}`}
                                  value={item.quantity}
                                  onChange={(e) => updateEngravingQuantity(item.id, e.target.value)}
                                  className="w-20 rounded border border-white/20 bg-[#0e1013] px-2 py-1 text-sm text-white"
                                />
                              </label>
                              <span className="w-20 text-right text-sm font-semibold text-white">
                                ₹{item.lineTotal}
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${item.fileName}`}
                                onClick={() => removeEngravingImage(item.id)}
                                className="rounded p-1.5 text-red-300 hover:bg-red-950/50 hover:text-red-200"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between rounded-md bg-white/5 px-4 py-3 text-sm">
                        <span className="text-white/80">
                          Total Quantity: <strong className="text-white">{engravingSummary.totalQuantity}</strong>
                        </span>
                        <span className="text-base font-semibold text-[#ff8076]">
                          Estimated Total: ₹{engravingSummary.totalAmount}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-white/50">No images uploaded yet. Upload at least one image to continue.</p>
                  )}
                </div>
              </>
            )}

            <label className="block text-sm font-medium text-white/85 md:col-span-2">
              {form.serviceType === "3d_printing" ? "Model notes (infill, orientation, tolerance)" : "Engraving / material notes"}
              <textarea
                rows={2}
                value={form.modelNotes}
                onChange={(e) => setForm({ ...form, modelNotes: e.target.value })}
                className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
              />
            </label>

            <label className="block text-sm font-medium text-white/85 md:col-span-2">
              Additional instructions
              <textarea
                rows={3}
                value={form.additionalInstructions}
                onChange={(e) => setForm({ ...form, additionalInstructions: e.target.value })}
                className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
              />
            </label>

            <div className="md:col-span-2 space-y-3">
              <input
                type="text"
                name="honeypot"
                value={orderHoneypot}
                onChange={(e) => setOrderHoneypot(e.target.value)}
                className="hidden"
                autoComplete="off"
                tabIndex={-1}
                aria-hidden="true"
              />
              <TurnstileWidget
                onToken={setOrderTurnstileToken}
                resetSignal={orderTurnstileReset}
                theme="dark"
              />
              <p className="rounded-md border border-amber-500/25 bg-amber-950/30 px-3 py-2 text-xs text-amber-200/90">
                Note: Unpaid orders are automatically expired and removed 30 days after creation.
              </p>
              <button
                type="submit"
                disabled={submitting || uploadingCount > 0}
                className="rounded-md bg-[#ff6257] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#e55349] disabled:opacity-50"
              >
                {submitting ? "Submitting order..." : "Submit Order Request"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
