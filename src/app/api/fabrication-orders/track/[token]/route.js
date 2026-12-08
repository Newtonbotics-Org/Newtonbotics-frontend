import { NextResponse } from "next/server";
import { forwardFabricationBackend, normalizeTrackingToken } from "@/lib/fabricationProxy.mjs";

export const dynamic = "force-dynamic";

export async function GET(_request, context) {
  const { token } = await context.params;
  const normalizedToken = normalizeTrackingToken(token);
  if (!/^[a-f0-9]{64}$/.test(normalizedToken)) {
    return NextResponse.json({ success: false, message: "Invalid tracking token" }, { status: 400 });
  }

  const result = await forwardFabricationBackend({
    path: `/fabrication-orders/track/${encodeURIComponent(normalizedToken)}`,
  });
  return NextResponse.json(result.body, { status: result.status });
}
