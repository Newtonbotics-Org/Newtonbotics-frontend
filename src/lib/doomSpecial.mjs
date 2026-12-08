export const DOOM_SPECIAL_PRODUCT = Object.freeze({
  serviceType: "doom_special",
  name: "Doctor Doom Doomsday Mask",
  modelUrl: "https://makerworld.com/en/models/3267759-doctor-doom-doomsday-mask#profileId-3705017",
  unitPrice: 849,
  minQuantity: 1,
  maxQuantity: 5,
  estimatedPrepTime: "3–4 days",
});

export const PHONE_REGEX = /^[+]?[0-9\s\-()]{7,20}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isDoomSpecialEnabled(env = process.env) {
  const raw = String(env?.NEXT_PUBLIC_DOOM_SPECIAL_ENABLED ?? "true").trim().toLowerCase();
  return raw !== "false" && raw !== "0" && raw !== "off" && raw !== "no";
}

export function normalizeDoomQuantity(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return DOOM_SPECIAL_PRODUCT.minQuantity;
  }
  return Math.max(
    DOOM_SPECIAL_PRODUCT.minQuantity,
    Math.min(DOOM_SPECIAL_PRODUCT.maxQuantity, num)
  );
}

export function calculateDoomSpecialTotal(quantity = 1) {
  const safeQty = normalizeDoomQuantity(quantity);
  return {
    unitPrice: DOOM_SPECIAL_PRODUCT.unitPrice,
    quantity: safeQty,
    total: safeQty * DOOM_SPECIAL_PRODUCT.unitPrice,
  };
}

export function validateDoomSpecialForm({ customerName, customerPhone, customerEmail, quantity = 1 }) {
  const name = typeof customerName === "string" ? customerName.trim() : "";
  const phone = typeof customerPhone === "string" ? customerPhone.trim() : "";
  const email = typeof customerEmail === "string" ? customerEmail.trim() : "";
  const qty = Number(quantity);

  if (name.length < 2 || name.length > 120) {
    return "Please enter your full name (at least 2 characters).";
  }
  if (!PHONE_REGEX.test(phone)) {
    return "Please enter a valid phone number (7–20 digits).";
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return "Please enter a valid email address.";
  }
  if (!Number.isInteger(qty) || qty < DOOM_SPECIAL_PRODUCT.minQuantity || qty > DOOM_SPECIAL_PRODUCT.maxQuantity) {
    return `Quantity must be a whole number between ${DOOM_SPECIAL_PRODUCT.minQuantity} and ${DOOM_SPECIAL_PRODUCT.maxQuantity}.`;
  }
  return null;
}
