import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  achievementYears,
  fetchPublicAchievements,
  filterAchievements,
  filterAchievementsByYear,
  formatTeamMembers,
  getAchievementImages,
  getSafeExternalUrl,
  sortAchievementsNewestFirst,
} from "../lib/achievementUtils.mjs";
import { fetchPublicAchievementsFromBackend } from "../lib/achievementsProxy.mjs";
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

test("achievement year filter, search filter, and year list use real record dates and handle missing dates", () => {
  const withUndated = [
    ...items,
    { date: null, createdAt: "2026-01-01", description: "Undated showcase milestone" },
  ];
  assert.deepEqual(achievementYears(withUndated), [2025, 2024, 2023]);
  assert.deepEqual(filterAchievementsByYear(withUndated, 2025), [items[1], items[3]]);
  assert.deepEqual(filterAchievements(withUndated, "all", "mars rover"), [items[2]]);
  assert.deepEqual(filterAchievements(withUndated, 2025, "drone"), [items[1]]);
  assert.deepEqual(filterAchievements(withUndated, "all", "undated").length, 1);
  assert.equal(sortAchievementsNewestFirst(withUndated)[0].description, "Undated showcase milestone");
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

test("same-origin proxy loads achievements and handles empty lists, 502/503, non-JSON, and network failures", async () => {
  const okResult = await fetchPublicAchievementsFromBackend({
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async (url) => {
      assert.equal(url, "https://api.example.com/api/achievements");
      return new Response(JSON.stringify({ success: true, data: { items: [items[0]] } }), { status: 200 });
    },
  });
  assert.equal(okResult.status, 200);
  assert.equal(okResult.body.data.items.length, 1);

  const emptyResult = await fetchPublicAchievementsFromBackend({
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async () => new Response(JSON.stringify({ success: true, data: { items: [] } }), { status: 200 }),
  });
  assert.equal(emptyResult.status, 200);
  assert.deepEqual(emptyResult.body.data.items, []);

  const unconfigured = await fetchPublicAchievementsFromBackend({ backendBaseUrl: "" });
  assert.equal(unconfigured.status, 503);

  const badGateway = await fetchPublicAchievementsFromBackend({
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async () => new Response("<html>Bad Gateway</html>", { status: 502 }),
  });
  assert.equal(badGateway.status, 502);
  assert.equal(badGateway.body.success, false);

  const unavailable = await fetchPublicAchievementsFromBackend({
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async () => new Response(JSON.stringify({ success: false, message: "Maintenance" }), { status: 503 }),
  });
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.body.message, "Maintenance");

  const invalidJsonOk = await fetchPublicAchievementsFromBackend({
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async () => new Response("not-json", { status: 200 }),
  });
  assert.equal(invalidJsonOk.status, 502);

  const networkError = await fetchPublicAchievementsFromBackend({
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async () => { throw new TypeError("fetch failed"); },
  });
  assert.equal(networkError.status, 502);
  assert.equal(networkError.body.success, false);
});

test("client fetchPublicAchievements uses /api/achievements, sanitizes Safari Load failed, and supports retry", async () => {
  let attempt = 0;
  const flakyFetcher = async (url) => {
    assert.equal(url, "/api/achievements");
    attempt += 1;
    if (attempt === 1) {
      throw new TypeError("Load failed");
    }
    return new Response(JSON.stringify({ success: true, data: { items: [items[1]] } }), { status: 200 });
  };

  await assert.rejects(
    () => fetchPublicAchievements({ fetcher: flakyFetcher }),
    (err) => err.message.includes("Unable to load achievements right now") && !err.message.includes("Load failed")
  );

  const retried = await fetchPublicAchievements({ fetcher: flakyFetcher });
  assert.equal(retried.length, 1);
  assert.equal(retried[0].competitionName, "Drone Challenge");

  const pageSource = readFileSync(resolve(process.cwd(), "src/app/achievements/page.jsx"), "utf8");
  assert.ok(pageSource.includes("fetchPublicAchievements"));
  assert.ok(pageSource.includes("Try again"));
});
