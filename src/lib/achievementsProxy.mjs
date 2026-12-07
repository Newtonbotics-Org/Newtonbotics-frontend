const DEFAULT_PROXY_TIMEOUT_MS = 15000;

export function normalizeBackendAchievementsBaseUrl(raw) {
  let value = String(raw || "").trim().replace(/^["']|["']$/g, "").trim();
  if (!value) return "";
  if (!/^https?:\/\//i.test(value)) value = "https://" + value;
  value = value.replace(/\/+$/, "");
  if (!/\/api$/i.test(value)) value += "/api";
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return value;
  } catch {
    return "";
  }
}

export function safeParseJson(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return { ok: false, data: null };
  }
  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false, data: null };
  }
}

export async function fetchPublicAchievementsFromBackend({
  fetcher = fetch,
  backendBaseUrl = normalizeBackendAchievementsBaseUrl(process.env.NEXT_PUBLIC_API_URL),
  timeoutMs = DEFAULT_PROXY_TIMEOUT_MS,
} = {}) {
  if (!backendBaseUrl) {
    return {
      status: 503,
      body: {
        success: false,
        message: "Achievements service is not configured.",
      },
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new Error("Upstream request timed out"));
  }, timeoutMs);

  try {
    const response = await fetcher(`${backendBaseUrl}/achievements`, {
      method: "GET",
      headers: { Accept: "application/json" },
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
          message: "Achievements service returned an invalid response.",
        },
      };
    }

    if (!response.ok) {
      return {
        status: response.status,
        body: {
          success: false,
          message:
            parsed.data.message ||
            parsed.data.error?.message ||
            "Could not load achievements.",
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
          ? "Achievements service timed out. Please try again."
          : "Could not reach the achievements service.",
      },
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
