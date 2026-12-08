import { normalizeBackendAchievementsBaseUrl, safeParseJson } from "./achievementsProxy.mjs";

const DEFAULT_TIMEOUT_MS = 15000;

export async function forwardFabricationBackend({
  path,
  method = "GET",
  body,
  fetcher = fetch,
  backendBaseUrl = normalizeBackendAchievementsBaseUrl(process.env.NEXT_PUBLIC_API_URL),
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (!backendBaseUrl) {
    return {
      status: 503,
      body: { success: false, message: "Order service is not configured." },
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new Error("Request timed out"));
  }, timeoutMs);

  try {
    const response = await fetcher(`${backendBaseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: controller.signal,
    });

    const rawText = await response.text();
    const parsed = safeParseJson(rawText);

    if (!parsed.ok || !parsed.data || typeof parsed.data !== "object") {
      return {
        status: response.ok ? 502 : response.status,
        body: {
          success: false,
          message: "Order service returned an invalid response.",
        },
      };
    }

    return {
      status: response.status,
      body: parsed.data,
    };
  } catch (error) {
    const isTimeout = error?.name === "AbortError";
    return {
      status: isTimeout ? 504 : 502,
      body: {
        success: false,
        message: isTimeout
          ? "Order service timed out. Please try again."
          : "Could not reach the order service.",
      },
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export function normalizeTrackingToken(raw) {
  if (typeof raw !== "string") return "";
  let value = raw.trim();
  if (!value) return "";
  try {
    value = decodeURIComponent(value).trim();
  } catch {
    // Keep trimmed value if percent-encoding is malformed
  }
  if (/^https?:\/\//i.test(value) || value.includes("token=")) {
    try {
      const parsed = new URL(
        value.startsWith("http") ? value : `https://placeholder.local/${value.replace(/^\/+/, "")}`
      );
      const fromQuery = parsed.searchParams.get("token");
      if (fromQuery) value = fromQuery.trim();
    } catch {
      const match = value.match(/[?&]token=([a-f0-9]{64})/i);
      if (match) value = match[1];
    }
  }
  return value.toLowerCase();
}
