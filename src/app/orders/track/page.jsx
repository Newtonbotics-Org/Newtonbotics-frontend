"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
import { normalizeTrackingToken } from "@/lib/fabricationProxy.mjs";

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "";
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialToken));
  const [error, setError] = useState("");

  const lookupOrder = useCallback(async (tokenValue) => {
    const clean = normalizeTrackingToken(tokenValue);
    if (!clean) {
      setOrder(null);
      setError("Please enter your 64-character tracking token.");
      return;
    }
    setTokenInput(clean);
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/fabrication-orders/track/${encodeURIComponent(clean)}`, {
        cache: "no-store",
      });
      const raw = await response.text();
      const data = raw ? JSON.parse(raw) : null;
      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Order not found or invalid tracking token.");
      }
      setOrder(data.data?.order || null);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : "Could not look up order.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken) {
      setTokenInput(normalizeTrackingToken(initialToken) || initialToken);
      void lookupOrder(initialToken);
    }
  }, [initialToken, lookupOrder]);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <Link href="/orders" className="inline-flex items-center gap-1.5 text-sm text-white/70 hover:text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to 3D Printing &amp; Laser Engraving</span>
        </Link>
        <h1 className="mt-3 font-space-grotesk text-4xl font-bold tracking-tight">Track Fabrication Order</h1>
        <p className="mt-2 text-sm text-white/65">
          Enter your secure tracking token from your confirmation email to view your order status.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void lookupOrder(tokenInput);
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <input
          type="text"
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder="Paste 64-character tracking token"
          className="flex-1 rounded-md border border-white/20 bg-[#15181d] px-3 py-2.5 font-mono text-sm text-white"
        />
        <button
          type="submit"
          disabled={loading || !tokenInput.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-[#ff6257] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e55349] disabled:opacity-50"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>{loading ? "Checking..." : "Track Order"}</span>
        </button>
      </form>

      {error ? (
        <div role="alert" className="rounded-md border border-red-400/40 bg-red-950/40 p-4 text-sm text-red-100">
          {error}
        </div>
      ) : null}

      {order ? (
        <section className="rounded-lg border border-white/10 bg-[#15181d] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <p className="font-mono text-xs text-[#ff8076]">{order.orderReference}</p>
              <h2 className="font-space-grotesk text-2xl font-semibold text-white">{order.modelName}</h2>
              <p className="text-sm text-white/65">
                {order.serviceType === "doom_special"
                  ? "Doom Special"
                  : order.serviceType === "laser_engraving"
                    ? "Laser Engraving"
                    : "3D Printing"}
                {order.serviceType === "doom_special" && order.quantity
                  ? ` · Qty ${order.quantity}`
                  : ""}
              </p>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
              {order.status}
            </span>
          </div>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-white/55">Quoted Amount</dt>
              <dd className="mt-0.5 font-semibold text-white">
                {typeof order.quotedAmount === "number" ? `₹${order.quotedAmount}` : "Pending review"}
              </dd>
            </div>
            <div>
              <dt className="text-white/55">Payment Status</dt>
              <dd className="mt-0.5 font-semibold capitalize text-white">
                {order.paymentStatus}
                {typeof order.paidAmount === "number" && order.paidAmount > 0
                  ? ` (₹${order.paidAmount} paid${order.refundedAmount ? `, ₹${order.refundedAmount} refunded` : ""})`
                  : ""}
              </dd>
            </div>
            {order.serviceType === "3d_printing" ? (
              <div>
                <dt className="text-white/55">Selected Colour(s)</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  {order.selectedColours?.length
                    ? order.selectedColours.join(", ")
                    : "Default single colour"}
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="text-white/55">
                {order.estimatedDeliveryDate || !order.estimatedPrepTime
                  ? "Expected Delivery Date"
                  : "Estimated Preparation Time"}
              </dt>
              <dd className="mt-0.5 font-semibold text-white">
                {order.estimatedDeliveryDate
                  ? new Date(order.estimatedDeliveryDate).toLocaleDateString("en-IN", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })
                  : order.estimatedPrepTime
                    ? order.estimatedPrepTime
                    : "Available after payment confirmation (+7 days)"}
              </dd>
              {order.deliveryDateHistory?.length ? (
                <p className="mt-1 text-xs text-white/55">
                  Updated by staff on{" "}
                  {new Date(
                    order.deliveryDateHistory[order.deliveryDateHistory.length - 1].changedAt
                  ).toLocaleDateString("en-IN")}
                </p>
              ) : null}
            </div>
            <div>
              <dt className="text-white/55">Completion Status</dt>
              <dd className="mt-0.5 font-semibold text-white">
                {order.completedAt
                  ? `Completed on ${new Date(order.completedAt).toLocaleDateString("en-IN")}`
                  : order.status === "Completed"
                    ? "Completed"
                    : "In progress / pending"}
              </dd>
            </div>
          </dl>

          {order.engravingImages?.length ? (
            <div className="border-t border-white/10 pt-4">
              <h3 className="mb-2 text-sm font-semibold text-white">Engraving Items ({order.totalEngravingQuantity || order.engravingImages.length})</h3>
              <ul className="space-y-2 text-xs text-white/80">
                {order.engravingImages.map((img, idx) => (
                  <li key={idx} className="flex items-center justify-between rounded bg-white/5 px-3 py-2">
                    <span className="truncate">{img.fileName}</span>
                    <span>
                      {img.quantity} × ₹{img.unitPrice} = <strong>₹{img.lineTotal}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {order.statusReason ? (
            <div className="rounded bg-white/5 p-3 text-sm text-white/80">
              <strong>Note:</strong> {order.statusReason}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <main className="min-h-screen bg-[#0e1013] px-4 pb-20 pt-24 text-white sm:px-8">
      <Suspense fallback={<div className="mx-auto max-w-3xl text-white/70">Loading tracker...</div>}>
        <TrackOrderContent />
      </Suspense>
    </main>
  );
}
