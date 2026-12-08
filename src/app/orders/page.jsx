"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, ImagePlus, Layers, Printer, Sparkles, Trash2 } from "lucide-react";
import {
  ENGRAVING_UNIT_PRICE,
  MAX_ENGRAVING_IMAGES,
  calculateEngravingTotals,
  isValidHttpUrl,
  normalizeEngravingQuantity,
  validateEngravingFile,
} from "@/lib/engravingOrder.mjs";

const AVAILABLE_COLOURS = ["Black", "White", "Red", "Blue", "Green", "Yellow", "Orange", "Grey", "Silver", "Transparent"];

const INITIAL_FORM = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  serviceType: "3d_printing",
  modelName: "",
  modelUrl: "",
  modelHeightCm: "",
  colourCount: 1,
  selectedColours: ["Black"],
  modelNotes: "",
  additionalInstructions: "",
};

export default function OrdersPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [engravingImages, setEngravingImages] = useState([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(null);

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

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || uploadingCount > 0) return;
    setError("");

    if (form.serviceType === "3d_printing" && !isValidHttpUrl(form.modelUrl)) {
      setError("Please enter a valid HTTP or HTTPS model URL.");
      return;
    }

    if (form.serviceType === "laser_engraving" && engravingImages.length === 0) {
      setError("Please upload at least one image for laser engraving.");
      return;
    }

    setSubmitting(true);

    try {
      const payload =
        form.serviceType === "laser_engraving"
          ? {
              customerName: form.customerName.trim(),
              customerPhone: form.customerPhone.trim(),
              customerEmail: form.customerEmail.trim(),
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
          : {
              customerName: form.customerName.trim(),
              customerPhone: form.customerPhone.trim(),
              customerEmail: form.customerEmail.trim(),
              serviceType: "3d_printing",
              modelName: form.modelName.trim(),
              modelUrl: form.modelUrl.trim(),
              modelHeightCm: form.modelHeightCm ? Number(form.modelHeightCm) : undefined,
              colourCount: Number(form.colourCount || 1),
              selectedColours: form.selectedColours,
              modelNotes: form.modelNotes.trim(),
              additionalInstructions: form.additionalInstructions.trim(),
            };

      const response = await fetch("/api/fabrication-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
    }
  };

  return (
    <main className="min-h-screen bg-[#0e1013] px-4 pb-20 pt-24 text-white sm:px-8">
      <div className="mx-auto max-w-5xl space-y-10">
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

        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-white/10 bg-[#15181d] p-6">
            <div className="mb-3 flex items-center gap-2 text-[#ff8076]">
              <Printer className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-space-grotesk text-xl font-semibold text-white">3D Printing</h2>
            </div>
            <p className="text-base font-semibold text-white">
              3D Printing starting at ₹50
            </p>
            <p className="mt-3 text-xs text-white/60">
              Submit your model link, dimensions, and preferred colours. Final quotation is confirmed by our lab team after reviewing your model.
            </p>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#15181d] p-6">
            <div className="mb-3 flex items-center gap-2 text-[#ff8076]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-space-grotesk text-xl font-semibold text-white">Laser Engraving Rate Card</h2>
            </div>
            <ul className="space-y-2 text-sm text-white/75">
              <li>Rate per engraved item: <strong>₹{ENGRAVING_UNIT_PRICE}</strong></li>
              <li>Upload one or more design images (PNG, JPG, WEBP, GIF, or SVG, up to 10 MB each).</li>
              <li>Set the exact quantity for each image — total = sum(quantity × ₹{ENGRAVING_UNIT_PRICE}).</li>
            </ul>
            <p className="mt-3 text-xs text-white/50">
              Production begins only after quotation approval and payment confirmation.
            </p>
          </div>
        </section>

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
              Email address *
              <input
                required
                type="email"
                value={form.customerEmail}
                onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
              />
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

                <label className="block text-sm font-medium text-white/85">
                  Model height in cm *
                  <input
                    required
                    type="number"
                    min="0.1"
                    max="500"
                    step="0.1"
                    value={form.modelHeightCm}
                    onChange={(e) => setForm({ ...form, modelHeightCm: e.target.value })}
                    placeholder="e.g., 12.5"
                    className="mt-1.5 w-full rounded-md border border-white/20 bg-[#0e1013] px-3 py-2 text-sm text-white"
                  />
                </label>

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
                    {AVAILABLE_COLOURS.map((colour) => {
                      const active = form.selectedColours.includes(colour);
                      return (
                        <button
                          key={colour}
                          type="button"
                          onClick={() => toggleColour(colour)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "border-[#ff6257] bg-[#ff6257]/20 text-white"
                              : "border-white/20 bg-[#0e1013] text-white/70 hover:border-white/40"
                          }`}
                        >
                          {colour}
                        </button>
                      );
                    })}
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

            <div className="md:col-span-2">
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
