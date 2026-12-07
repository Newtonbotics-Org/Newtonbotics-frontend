import { NextResponse } from "next/server";
import { fetchPublicAchievementsFromBackend } from "@/lib/achievementsProxy.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await fetchPublicAchievementsFromBackend();
  return NextResponse.json(result.body, { status: result.status });
}
