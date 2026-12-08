import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { forwardFabricationBackend, normalizeTrackingToken } from "../lib/fabricationProxy.mjs";
import {
  ENGRAVING_UNIT_PRICE,
  calculateEngravingTotals,
  isValidHttpUrl,
  normalizeEngravingQuantity,
  validateEngravingFile,
} from "../lib/engravingOrder.mjs";

test("fabrication proxy forwards order submission and tracking, and handles non-JSON/network errors", async () => {
  const created = await forwardFabricationBackend({
    path: "/fabrication-orders",
    method: "POST",
    body: { customerName: "Test" },
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async (url, options) => {
      assert.equal(url, "https://api.example.com/api/fabrication-orders");
      assert.equal(options.method, "POST");
      return new Response(
        JSON.stringify({ success: true, data: { orderReference: "NB-ORD-1", trackingToken: "a".repeat(64) } }),
        { status: 201 }
      );
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.orderReference, "NB-ORD-1");

  const htmlErr = await forwardFabricationBackend({
    path: "/fabrication-orders/rate-card",
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async () => new Response("<html>502</html>", { status: 502 }),
  });
  assert.equal(htmlErr.status, 502);
  assert.equal(htmlErr.body.success, false);

  const netErr = await forwardFabricationBackend({
    path: "/fabrication-orders/rate-card",
    backendBaseUrl: "https://api.example.com/api",
    fetcher: async () => { throw new TypeError("Load failed"); },
  });
  assert.equal(netErr.status, 502);
  assert.equal(netErr.body.success, false);
});

test("frontend navbar, /orders page, and /orders/track page are properly wired", () => {
  const navbar = readFileSync(resolve(process.cwd(), "src/app/components/navbar.jsx"), "utf8");
  const ordersPage = readFileSync(resolve(process.cwd(), "src/app/orders/page.jsx"), "utf8");
  const trackPage = readFileSync(resolve(process.cwd(), "src/app/orders/track/page.jsx"), "utf8");

  assert.ok(navbar.includes('"/orders"'));
  assert.ok(ordersPage.includes("https://makerworld.com/en"));
  assert.ok(ordersPage.includes('target="_blank"'));
  assert.ok(ordersPage.includes("Browse Models on MakerWorld"));
  assert.ok(ordersPage.includes("Paste your MakerWorld model link here"));
  assert.ok(ordersPage.indexOf("Browse Models on MakerWorld") > ordersPage.indexOf("Submit an Order"));
  assert.ok(ordersPage.includes("3D Printing starting at ₹50"));
  assert.ok(!ordersPage.includes("1.40"));
  assert.ok(!ordersPage.includes("₹15"));
  assert.ok(!ordersPage.includes("₹30"));
  assert.ok(ordersPage.includes("/api/fabrication-orders"));
  assert.ok(ordersPage.includes("/api/fabrication-orders/upload-sign"));
  assert.ok(!ordersPage.includes("competitionName"));
  assert.ok(!ordersPage.includes("Engraving dimensions"));
  assert.ok(!ordersPage.includes("engravingDimensions"));
  assert.ok(trackPage.includes("/api/fabrication-orders/track/"));
  assert.ok(trackPage.includes("normalizeTrackingToken"));
  assert.ok(trackPage.includes("engravingImages"));
  assert.ok(trackPage.includes("Suspense"));
});

test("normalizeTrackingToken handles raw, uppercase, URL-encoded, full URL, and invalid tokens", () => {
  const sample = "a1b2c3d4".repeat(8);
  assert.equal(normalizeTrackingToken(sample), sample);
  assert.equal(normalizeTrackingToken(sample.toUpperCase()), sample);
  assert.equal(normalizeTrackingToken(`  ${sample}  `), sample);
  assert.equal(normalizeTrackingToken(encodeURIComponent(` ${sample.toUpperCase()} `)), sample);
  assert.equal(
    normalizeTrackingToken(`http://localhost:3000/orders/track?token=${sample.toUpperCase()}`),
    sample
  );
  assert.equal(normalizeTrackingToken(""), "");
  assert.equal(/^[a-f0-9]{64}$/.test(normalizeTrackingToken("bad-token")), false);
});

test("model URL HTTP/HTTPS validator accepts valid URLs and rejects unsafe/invalid URLs", () => {
  assert.equal(isValidHttpUrl("https://makerworld.com/en/models/12345"), true);
  assert.equal(isValidHttpUrl("http://example.com/model.stl"), true);
  assert.equal(isValidHttpUrl("javascript:alert(1)"), false);
  assert.equal(isValidHttpUrl("ftp://example.com/file.stl"), false);
  assert.equal(isValidHttpUrl("not-a-url"), false);
  assert.equal(isValidHttpUrl(""), false);
});

test("laser engraving multi-image pricing and file validation helpers work accurately", () => {
  assert.equal(ENGRAVING_UNIT_PRICE, 80);

  const items = [
    { id: "1", fileName: "badge.png", quantity: 2 },
    { id: "2", fileName: "logo.svg", quantity: 3 },
    { id: "3", fileName: "plate.jpg", quantity: 1 },
  ];
  const totals = calculateEngravingTotals(items);
  assert.equal(totals.totalQuantity, 6);
  assert.equal(totals.totalAmount, 480);
  assert.deepEqual(
    totals.items.map((i) => i.lineTotal),
    [160, 240, 80]
  );

  const afterRemove = calculateEngravingTotals(items.filter((i) => i.id !== "2"));
  assert.equal(afterRemove.totalQuantity, 3);
  assert.equal(afterRemove.totalAmount, 240);

  assert.equal(normalizeEngravingQuantity("4"), 4);
  assert.equal(normalizeEngravingQuantity("0"), 1);
  assert.equal(normalizeEngravingQuantity("-3"), 1);

  assert.equal(validateEngravingFile({ name: "logo.png", type: "image/png", size: 1024 }), null);
  assert.equal(validateEngravingFile({ name: "vector.svg", type: "image/svg+xml", size: 2048 }), null);
  assert.equal(typeof validateEngravingFile({ name: "malware.exe", type: "application/x-msdownload", size: 1024 }), "string");
  assert.equal(typeof validateEngravingFile({ name: "huge.png", type: "image/png", size: 15 * 1024 * 1024 }), "string");
});
