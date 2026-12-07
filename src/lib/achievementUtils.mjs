import { getSafeExternalUrl } from "./sanitizeHtml.mjs";

export { getSafeExternalUrl };

function validDateTimestamp(value) {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function sortAchievementsNewestFirst(items) {
  return [...items].sort((a, b) => {
    const aMs = validDateTimestamp(a?.date) ?? validDateTimestamp(a?.createdAt) ?? 0;
    const bMs = validDateTimestamp(b?.date) ?? validDateTimestamp(b?.createdAt) ?? 0;
    return bMs - aMs;
  });
}

export function filterAchievementsByYear(items, year) {
  if (year === "all") return items;
  return items.filter((item) => {
    const ms = validDateTimestamp(item?.date);
    return ms !== null && new Date(ms).getFullYear() === Number(year);
  });
}

export function achievementYears(items) {
  return [
    ...new Set(
      items
        .map((item) => {
          const ms = validDateTimestamp(item?.date);
          return ms !== null ? new Date(ms).getFullYear() : NaN;
        })
        .filter(Number.isFinite)
    ),
  ].sort((a, b) => b - a);
}

export function filterAchievements(items, year, query) {
  const byYear = filterAchievementsByYear(items, year);
  const needle = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (!needle) return byYear;
  return byYear.filter((item) => {
    const haystack = [
      item.award,
      item.competitionName,
      item.organizer,
      item.location,
      item.description,
      item.projectId?.title,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export function getAchievementImages(item) {
  if (!Array.isArray(item?.images)) return [];
  return item.images.map(getSafeExternalUrl).filter(Boolean);
}

export function formatTeamMembers(teamMembers) {
  if (!Array.isArray(teamMembers)) return "";
  return teamMembers
    .map((member) => {
      if (!member || typeof member !== "object") return "";
      return `${member.firstName || ""} ${member.lastName || ""}`.trim();
    })
    .filter(Boolean)
    .join(", ");
}

export function normalizeAchievementLoadError(cause) {
  const message = typeof cause?.message === "string" ? cause.message.trim() : "";
  const isBrowserNetworkError =
    cause?.name === "TypeError" &&
    (!message ||
      message === "Load failed" ||
      message === "Failed to fetch" ||
      message.toLowerCase().includes("networkerror"));

  if (isBrowserNetworkError) {
    return "Unable to load achievements right now. Please check your connection and try again.";
  }

  return message || "Could not load achievements right now. Please try again.";
}

export async function fetchPublicAchievements({ fetcher = fetch, signal } = {}) {
  try {
    const response = await fetcher("/api/achievements", {
      signal,
      cache: "no-store",
    });

    const rawText = await response.text();
    let data = null;
    if (rawText && rawText.trim()) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
    }

    if (!data || typeof data !== "object") {
      throw new Error("Could not load achievements right now. Please try again.");
    }

    if (!response.ok || !data.success) {
      throw new Error(
        data.message ||
          data.error?.message ||
          "Could not load achievements right now. Please try again."
      );
    }

    return Array.isArray(data.data?.items) ? data.data.items : [];
  } catch (cause) {
    if (cause?.name === "AbortError") {
      throw cause;
    }
    throw new Error(normalizeAchievementLoadError(cause));
  }
}
