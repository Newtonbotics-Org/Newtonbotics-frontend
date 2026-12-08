import { NextResponse } from "next/server";
import { forwardFabricationBackend } from "@/lib/fabricationProxy.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await forwardFabricationBackend({ path: "/fabrication-orders/rate-card" });
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON request body" }, { status: 400 });
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ success: false, message: "Invalid order payload" }, { status: 400 });
  }

  const result = await forwardFabricationBackend({
    path: "/fabrication-orders",
    method: "POST",
    body: payload,
  });
  return NextResponse.json(result.body, { status: result.status });
}
