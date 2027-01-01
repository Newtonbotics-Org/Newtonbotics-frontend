import { NextResponse } from "next/server.js";
import { createCsrfPair, CSRF_COOKIE, csrfCookieOptions } from "../../../../lib/csrf.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { cookieValue, token } = createCsrfPair();
  const response = NextResponse.json(
    { success: true, csrfToken: token },
    { headers: { "Cache-Control": "private, no-store" } }
  );
  response.cookies.set(CSRF_COOKIE, cookieValue, csrfCookieOptions());
  return response;
}
