import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { forwardFabricationBackend, normalizeTrackingToken } from "../lib/fabricationProxy.mjs";
import {
  DOOM_SPECIAL_PRODUCT,
  calculateDoomSpecialTotal,
  isDoomSpecialEnabled,
  normalizeDoomQuantity,
  validateAndNormalizeEmail,
  validateAndNormalizeIndianMobile,
  validateDoomSpecialForm,
} from "../lib/doomSpecial.mjs";
import {
  ENGRAVING_UNIT_PRICE,
  calculateEngravingTotals,
  isValidHttpUrl,
  normalizeEngravingQuantity,
  validateEngravingFile,
} from "../lib/engravingOrder.mjs";
import {
  DEFAULT_SIZING_LABEL,
  MAX_MODEL_HEIGHT_CM,
  MAX_MODEL_HEIGHT_MM,
  SIZING_MODES,
  build3DPrintingOrderPayload,
  calculateProportionalDimensions,
  validate3DPrintingSizing,
  validateModelHeight,
} from "../lib/fabricationOrderSizing.mjs";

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
  assert.ok(!ordersPage.includes("3D Printing Rate Card"));
  assert.ok(!ordersPage.includes("Laser Engraving Rate Card"));
  assert.ok(ordersPage.includes("/api/fabrication-orders/colours"));
  assert.ok(!/const AVAILABLE_COLOURS\s*=/.test(ordersPage));
  assert.ok(trackPage.includes("selectedColours"));
  assert.ok(trackPage.includes("estimatedDeliveryDate"));
  assert.ok(trackPage.includes("deliveryDateHistory"));
  assert.equal(existsSync(resolve(process.cwd(), "src/app/api/fabrication-orders/colours/route.js")), true);
  assert.ok(!ordersPage.includes("₹1.40 per gram"));
  assert.ok(!ordersPage.includes("₹0.30 per minute"));
  assert.ok(!ordersPage.includes("nearest ₹10"));
  assert.ok(ordersPage.includes("sizingMode: SIZING_MODES.DEFAULT"));
  assert.ok(ordersPage.includes("DEFAULT_SIZING_LABEL"));

  const ordersApiRoute = readFileSync(resolve(process.cwd(), "src/app/api/fabrication-orders/route.js"), "utf8");
  assert.ok(!ordersApiRoute.includes("/fabrication-orders/rate-card"));

  assert.equal(DEFAULT_SIZING_LABEL, "Default (Original Model Size)");
  assert.equal(validate3DPrintingSizing({ sizingMode: SIZING_MODES.DEFAULT, modelHeightCm: "" }).valid, true);
  assert.equal(validate3DPrintingSizing({ sizingMode: SIZING_MODES.CUSTOM, modelHeightCm: "" }).valid, false);
  assert.equal(validate3DPrintingSizing({ sizingMode: SIZING_MODES.CUSTOM, modelHeightCm: "15.5" }).modelHeightCm, 15.5);

  const defaultPayload = build3DPrintingOrderPayload({
    customerName: "Test",
    customerPhone: "+91 9876543210",
    customerEmail: "test@example.com",
    modelName: "Bracket",
    modelUrl: "https://makerworld.com/en/models/1",
    sizingMode: SIZING_MODES.DEFAULT,
    modelHeightCm: "99",
  });
  assert.equal(defaultPayload.sizingMode, "default");
  assert.equal(defaultPayload.modelHeightCm, undefined);

  const customPayload = build3DPrintingOrderPayload({
    customerName: "Test",
    customerPhone: "+91 9876543210",
    customerEmail: "test@example.com",
    modelName: "Bracket",
    modelUrl: "https://makerworld.com/en/models/1",
    sizingMode: SIZING_MODES.CUSTOM,
    modelHeightCm: "12.5",
  });
  assert.equal(customPayload.sizingMode, "custom");
  assert.equal(customPayload.modelHeightCm, 12.5);

  // 25 cm (250 mm) max height-only enforcement across both default and custom modes + proportional scaling
  assert.equal(MAX_MODEL_HEIGHT_CM, 25);
  assert.equal(MAX_MODEL_HEIGHT_MM, 250);
  assert.ok(!ordersPage.includes("Width X"));
  assert.ok(!ordersPage.includes("Depth Y"));
  assert.equal(validateModelHeight({ height: 25, unit: "cm" }).valid, true);
  assert.equal(validateModelHeight({ height: 250, unit: "mm" }).valid, true);
  assert.equal(validateModelHeight({ height: 25.1, unit: "cm" }).valid, false);
  assert.equal(validateModelHeight({ height: 251, unit: "mm" }).valid, false);

  assert.equal(
    validate3DPrintingSizing({ sizingMode: SIZING_MODES.DEFAULT, originalHeightMm: 250 }).valid,
    true
  );
  assert.equal(
    validate3DPrintingSizing({ sizingMode: SIZING_MODES.DEFAULT, originalHeightMm: 251 }).valid,
    false
  );
  assert.equal(
    validate3DPrintingSizing({ sizingMode: SIZING_MODES.CUSTOM, modelHeightCm: 25.1 }).valid,
    false
  );
  assert.equal(
    validate3DPrintingSizing({ sizingMode: SIZING_MODES.CUSTOM, modelHeightCm: 25 }).valid,
    true
  );

  // Proportional width/depth calculation when resizing based on height
  assert.deepEqual(
    calculateProportionalDimensions({
      originalWidthMm: 100,
      originalDepthMm: 50,
      originalHeightMm: 200,
      targetHeightCm: 10,
    }),
    { scale: 0.5, widthCm: 5, depthCm: 2.5, heightCm: 10 }
  );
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

test("Doom Special feature flag, ₹499 quantity (1–5), updated MakerWorld link, email validation, and logo work", () => {
  assert.equal(DOOM_SPECIAL_PRODUCT.unitPrice, 499);
  assert.equal(
    DOOM_SPECIAL_PRODUCT.modelUrl,
    "https://makerworld.com/en/models/3170381-dr-doom-mask-marvel-doctor-doom-cosplay-mask?from=search#profileId-3584343"
  );
  assert.equal(DOOM_SPECIAL_PRODUCT.minQuantity, 1);
  assert.equal(DOOM_SPECIAL_PRODUCT.maxQuantity, 5);
  assert.equal(DOOM_SPECIAL_PRODUCT.estimatedPrepTime, "3–4 days");
  assert.equal(isDoomSpecialEnabled({}), true);
  assert.equal(isDoomSpecialEnabled({ NEXT_PUBLIC_DOOM_SPECIAL_ENABLED: "false" }), false);
  assert.equal(isDoomSpecialEnabled({ NEXT_PUBLIC_DOOM_SPECIAL_ENABLED: "0" }), false);

  assert.equal(calculateDoomSpecialTotal(1).total, 499);
  assert.equal(calculateDoomSpecialTotal(2).total, 998);
  assert.equal(calculateDoomSpecialTotal(3).total, 1497);
  assert.equal(calculateDoomSpecialTotal(5).total, 2495);
  assert.equal(normalizeDoomQuantity(0), 1);
  assert.equal(normalizeDoomQuantity(-2), 1);
  assert.equal(normalizeDoomQuantity(1.5), 1);
  assert.equal(normalizeDoomQuantity(6), 5);

  assert.equal(
    validateDoomSpecialForm({
      customerName: "Victor",
      customerPhone: "+91 9876543210",
      customerEmail: "victor@example.com",
      quantity: 5,
    }),
    null
  );
  assert.equal(
    typeof validateDoomSpecialForm({
      customerName: "Victor",
      customerPhone: "+91 9876543210",
      customerEmail: "bad-email",
      quantity: 1,
    }),
    "string"
  );
  assert.equal(
    typeof validateDoomSpecialForm({
      customerName: "",
      customerPhone: "+91 9876543210",
      customerEmail: "victor@example.com",
      quantity: 1,
    }),
    "string"
  );
  assert.equal(
    typeof validateDoomSpecialForm({
      customerName: "Victor",
      customerPhone: "123",
      customerEmail: "victor@example.com",
      quantity: 1,
    }),
    "string"
  );
  assert.equal(
    typeof validateDoomSpecialForm({
      customerName: "Victor",
      customerPhone: "+91 9876543210",
      customerEmail: "victor@example.com",
      quantity: 0,
    }),
    "string"
  );
  assert.equal(
    typeof validateDoomSpecialForm({
      customerName: "Victor",
      customerPhone: "+91 9876543210",
      customerEmail: "victor@example.com",
      quantity: 6,
    }),
    "string"
  );
  assert.equal(
    typeof validateDoomSpecialForm({
      customerName: "Victor",
      customerPhone: "+91 9876543210",
      customerEmail: "victor@example.com",
      quantity: 1.5,
    }),
    "string"
  );

  const ordersPage = readFileSync(resolve(process.cwd(), "src/app/orders/page.jsx"), "utf8");
  const trackPage = readFileSync(resolve(process.cwd(), "src/app/orders/track/page.jsx"), "utf8");
  const doomCss = readFileSync(resolve(process.cwd(), "src/app/orders/doom.css"), "utf8");
  assert.ok(ordersPage.includes("Enter Doom&apos;s Special"));
  assert.ok(ordersPage.includes("LIMITED EDITION DROP"));
  assert.ok(!ordersPage.includes("Limited Edition Drop · ₹"));
  assert.ok(!ordersPage.includes("— ready in "));
  assert.ok(ordersPage.includes("Back to Regular Orders"));
  assert.ok(ordersPage.includes("/brand/newtonbotics-doom-logo.jpg"));
  assert.ok(ordersPage.includes("/brand/doom-doomsday-mask.webp"));
  assert.ok(!ordersPage.includes("Product photo coming soon"));
  assert.ok(!ordersPage.includes("sum(quantity"));
  assert.ok(ordersPage.includes("Decrease quantity"));
  assert.ok(ordersPage.includes("Increase quantity"));
  assert.ok(ordersPage.includes("isDoomSpecialEnabled"));
  assert.ok(doomCss.includes("prefers-reduced-motion: reduce"));
  assert.ok(trackPage.includes("doom_special"));
  assert.ok(trackPage.includes("estimatedPrepTime"));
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

test("Indian mobile and email validation accept valid formats, normalize, and reject invalid inputs", () => {
  for (const rawPhone of ["9876543210", " 919876543210 ", "+91 98765 43210", "+91-9876543210"]) {
    const res = validateAndNormalizeIndianMobile(rawPhone);
    assert.equal(res.valid, true, `Expected valid phone: ${rawPhone}`);
    assert.equal(res.value, "+919876543210");
  }

  for (const badPhone of ["", "12345", "1234567890", "9999999999", "98765abc10", "+14155552671"]) {
    const res = validateAndNormalizeIndianMobile(badPhone);
    assert.equal(res.valid, false, `Expected invalid phone: ${badPhone}`);
  }

  const goodEmail = validateAndNormalizeEmail("  Alice.Smith+doom@Gmail.Com  ");
  assert.equal(goodEmail.valid, true);
  assert.equal(goodEmail.value, "alice.smith+doom@gmail.com");

  for (const collegeEmail of [
    "student@rishihood.edu.in",
    "Student@RISHIHOOD.EDU.IN",
    "alice@mail.rishihood.edu.in",
    "bob@cs.dept.Rishihood.Edu.In",
  ]) {
    const res = validateAndNormalizeEmail(collegeEmail);
    assert.equal(res.valid, false, `Expected rejected college email: ${collegeEmail}`);
    assert.equal(
      res.error,
      "Please use your personal email address instead of your Rishihood college email."
    );
  }

  for (const badEmail of ["", "not-an-email", "a..b@example.com", "user@localhost", "user@-bad.com"]) {
    const res = validateAndNormalizeEmail(badEmail);
    assert.equal(res.valid, false, `Expected invalid email: ${badEmail}`);
  }

  const ordersPageSource = readFileSync(
    resolve(process.cwd(), "src/app/orders/page.jsx"),
    "utf8"
  );
  assert.match(ordersPageSource, /Personal Email Address \*/);
  assert.ok(
    ordersPageSource.includes(
      "Please enter your personal email address. College email addresses ending in rishihood.edu.in are not supported because our email notifications may not reach them."
    )
  );
});
