import assert from "node:assert/strict";
import test from "node:test";
import { achievementYears, filterAchievementsByYear, sortAchievementsNewestFirst } from "../lib/achievementUtils.mjs";

const items = [
  { date: "2023-04-01" },
  { date: "2025-02-01" },
  { date: "2024-06-01" },
  { date: "2025-01-01" },
];

test("achievement year filter and year list use real record dates", () => {
  assert.deepEqual(achievementYears(items), [2025, 2024, 2023]);
  assert.deepEqual(filterAchievementsByYear(items, 2025), [items[1], items[3]]);
});

test("achievement sorting returns newest first without mutating its input", () => {
  assert.deepEqual(sortAchievementsNewestFirst(items), [items[1], items[3], items[2], items[0]]);
  assert.equal(items[0].date, "2023-04-01");
});