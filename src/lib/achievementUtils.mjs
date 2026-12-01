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