import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  achievementYears,
  filterAchievements,
  filterAchievementsByYear,
  formatTeamMembers,
  getAchievementImages,
  getSafeExternalUrl,
  sortAchievementsNewestFirst,
} from "../lib/achievementUtils.mjs";
import { sanitizeNewsHtml } from "../lib/sanitizeHtml.mjs";

const items = [
  {
    date: "2023-04-01",
    award: "Runner-Up",
    competitionName: "RoboCon",
    organizer: "ABU",
    location: "Pune",
    images: ["https://cdn.example.com/a.jpg", "javascript:alert(1)", "data:text/html,<script>"],
    proofUrl: "https://example.com/cert.pdf",
    teamMembers: [{ firstName: "Aarush", lastName: "Gupta" }, { firstName: "Riya" }],
  },
  {
    date: "2025-02-01",
    award: "First Place",
    competitionName: "Drone Challenge",
    proofUrl: "javascript:alert(1)",
  },
  {
    date: "2024-06-01",
    award: "Best Design",
    competitionName: "Rover Cup",
    projectId: { title: "Mars Rover" },
  },
  {
    date: "2025-01-01",
    award: "Finalist",
    competitionName: "AI Bot",
  },
];

test("achievement year filter, search filter, and year list use real record dates", () => {
  assert.deepEqual(achievementYears(items), [2025, 2024, 2023]);
  assert.deepEqual(filterAchievementsByYear(items, 2025), [items[1], items[3]]);
  assert.deepEqual(filterAchievements(items, "all", "mars rover"), [items[2]]);
  assert.deepEqual(filterAchievements(items, 2025, "drone"), [items[1]]);
});

test("achievement sorting returns newest first without mutating its input", () => {
  assert.deepEqual(sortAchievementsNewestFirst(items), [items[1], items[3], items[2], items[0]]);
  assert.equal(items[0].date, "2023-04-01");
});

test("SEC-11: getSafeExternalUrl allows http/https and rejects unsafe schemes", () => {
  assert.equal(getSafeExternalUrl("https://example.com/proof.pdf"), "https://example.com/proof.pdf");
  assert.equal(getSafeExternalUrl("http://example.com/proof"), "http://example.com/proof");
  assert.equal(getSafeExternalUrl("javascript:alert(1)"), null);
  assert.equal(getSafeExternalUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(getSafeExternalUrl("vbscript:msgbox(1)"), null);
  assert.equal(getSafeExternalUrl("not-a-url"), null);
  assert.equal(getSafeExternalUrl(""), null);
});

test("SEC-11: getAchievementImages filters unsafe image URLs and formatTeamMembers handles missing fields", () => {
  assert.deepEqual(getAchievementImages(items[0]), ["https://cdn.example.com/a.jpg"]);
  assert.deepEqual(getAchievementImages(items[1]), []);
  assert.equal(formatTeamMembers(items[0].teamMembers), "Aarush Gupta, Riya");
  assert.equal(formatTeamMembers(undefined), "");
});

test("SEC-11: sanitizeNewsHtml strips scripts, event handlers, and unsafe URLs while keeping safe markup", () => {
  const dirty =
    '<p onclick="alert(1)">Hello <strong>World</strong></p>' +
    '<script>alert("xss")</script>' +
    '<svg onload="alert(1)"><circle /></svg>' +
    '<img src="https://cdn.example.com/pic.jpg" onerror="alert(1)" alt="Pic" />' +
    '<img src="javascript:alert(1)" alt="Bad" />' +
    '<a href="javascript:alert(1)">Bad Link</a>' +
    '<a href="https://newtonbotics.in/events" onclick="steal()">Good Link</a>';

  const clean = sanitizeNewsHtml(dirty);
  assert.ok(!clean.includes("<script"));
  assert.ok(!clean.includes("<svg"));
  assert.ok(!clean.includes("onclick"));
  assert.ok(!clean.includes("onerror"));
  assert.ok(!clean.includes("javascript:"));
  assert.ok(clean.includes("<p>Hello <strong>World</strong></p>"));
  assert.ok(clean.includes('src="https://cdn.example.com/pic.jpg"'));
  assert.ok(clean.includes('href="https://newtonbotics.in/events"'));
  assert.ok(clean.includes('rel="noopener noreferrer"'));
});

test("INC-04: sitemap includes /achievements and achievements layout exports metadata", () => {
  const sitemapSource = readFileSync(resolve(process.cwd(), "src/app/sitemap.js"), "utf8");
  const layoutSource = readFileSync(resolve(process.cwd(), "src/app/achievements/layout.jsx"), "utf8");
  assert.ok(sitemapSource.includes('"/achievements"'));
  assert.ok(layoutSource.includes("export const metadata"));
  assert.ok(layoutSource.includes('canonical: "/achievements"'));
});
