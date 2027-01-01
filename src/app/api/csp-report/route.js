import { NextResponse } from "next/server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const recentReports = new Map();
const MAX_REPORTS_PER_MINUTE = 30;

function stripQuery(raw) {
  try {
    const u = new URL(String(raw || ""));
    return `${u.origin}${u.pathname}`;
  } catch {
    return String(raw || "").split("?")[0].slice(0, 200);
  }
}

export async function POST(request) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const entry = recentReports.get(ip);
  if (entry && entry.resetAt > now) {
    if (entry.count >= MAX_REPORTS_PER_MINUTE) {
      return new NextResponse(null, { status: 429, headers: { "Retry-After": "60" } });
    }
    entry.count += 1;
  } else {
    if (recentReports.size >= 500) {
      const oldest = recentReports.keys().next().value;
      if (oldest) recentReports.delete(oldest);
    }
    recentReports.set(ip, { count: 1, resetAt: now + 60_000 });
  }

  try {
    const text = (await request.text()).slice(0, 4096);
    const parsed = JSON.parse(text || "{}");
    const report = parsed?.["csp-report"] || parsed || {};
    console.warn("[CSP-REPORT][frontend]", {
      documentUri: stripQuery(report["document-uri"]),
      violatedDirective: String(report["violated-directive"] || report["effective-directive"] || "").slice(0, 100),
      blockedUri: stripQuery(report["blocked-uri"]),
    });
  } catch {
    // Ignore malformed CSP reports
  }

  return new NextResponse(null, { status: 204 });
}
