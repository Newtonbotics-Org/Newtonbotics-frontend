import { getSafeExternalUrl } from "./sanitizeHtml.mjs";

export { getSafeExternalUrl };

export function sortAchievementsNewestFirst(items) {
  return [...items].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function filterAchievementsByYear(items, year) {
  if (year === "all") return items;
  return items.filter((item) => new Date(item.date).getFullYear() === Number(year));
}

export function achievementYears(items) {
  return [...new Set(items.map((item) => new Date(item.date).getFullYear()))]
    .filter(Number.isFinite).sort((a, b) => b - a);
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
