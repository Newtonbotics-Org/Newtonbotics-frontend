import { NextResponse } from "next/server";
import { forwardFabricationBackend } from "@/lib/fabricationProxy.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await forwardFabricationBackend({
    path: "/fabrication-orders/colours",
    method: "GET",
  });
  return NextResponse.json(result.body, { status: result.status });
}
