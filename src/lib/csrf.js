import crypto from "node:crypto";

export const CSRF_COOKIE = "nb_csrf_secret";
export const CSRF_HEADER = "x-csrf-token";
const CSRF_TTL_SECONDS = 60 * 60 * 24;

function getCsrfSecret() {
  return (
    process.env.CSRF_SECRET ||
    process.env.JWT_SECRET ||
    "newtonbotics-dev-csrf-secret-change-in-prod"
  );
}

export function createCsrfPair() {
  const nonce = crypto.randomBytes(24).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getCsrfSecret())
    .update(nonce)
    .digest("base64url");
  return {
    cookieValue: nonce,
    token: `${nonce}.${sig}`,
  };
}

export function verifyCsrfToken(cookieValue, headerToken) {
  if (
    typeof cookieValue !== "string" ||
    typeof headerToken !== "string" ||
    !cookieValue ||
    !headerToken
  ) {
    return false;
  }
  const parts = headerToken.split(".");
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig || nonce !== cookieValue) return false;

  const expectedSig = crypto
    .createHmac("sha256", getCsrfSecret())
    .update(nonce)
    .digest("base64url");

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function csrfCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: CSRF_TTL_SECONDS,
  };
}

export function isSameOriginBrowserRequest(request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.trim();
  let urlHost = "";
  try {
    urlHost = request.url ? new URL(request.url).host : "";
  } catch {
    urlHost = "";
  }

  try {
    const originHost = new URL(origin).host;
    return Boolean(originHost) && [forwardedHost, hostHeader, urlHost].filter(Boolean).includes(originHost);
  } catch {
    return false;
  }
}
