export const DOOM_SPECIAL_PRODUCT = Object.freeze({
  serviceType: "doom_special",
  name: "Doctor Doom Doomsday Mask",
  modelUrl: "https://makerworld.com/en/models/3170381-dr-doom-mask-marvel-doctor-doom-cosplay-mask?from=search#profileId-3584343",
  unitPrice: 499,
  minQuantity: 1,
  maxQuantity: 5,
  estimatedPrepTime: "3–4 days",
});

export const EMAIL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

export function validateAndNormalizeIndianMobile(raw) {
  if (typeof raw !== "string") {
    return { valid: false, value: "", error: "Please enter a valid 10-digit Indian mobile number (optional +91 or 91)." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: "", error: "Please enter your mobile number." };
  }
  if (/[a-zA-Z]/.test(trimmed)) {
    return { valid: false, value: "", error: "Mobile number cannot contain letters." };
  }
  if (!/^[+\d\s\-()]+$/.test(trimmed)) {
    return { valid: false, value: "", error: "Mobile number contains invalid characters." };
  }

  let compact = trimmed.replace(/[\s\-()]/g, "");
  if (compact.startsWith("+")) {
    if (!compact.startsWith("+91")) {
      return { valid: false, value: "", error: "Please enter an Indian mobile number (+91 or 10 digits)." };
    }
    compact = compact.slice(3);
  } else if (compact.length === 12 && compact.startsWith("91")) {
    compact = compact.slice(2);
  }

  if (!/^[6-9]\d{9}$/.test(compact)) {
    return {
      valid: false,
      value: "",
      error: "Please enter a valid 10-digit Indian mobile number starting with 6–9 (optional +91 or 91).",
    };
  }

  if (/^(\d)\1{9}$/.test(compact)) {
    return { valid: false, value: "", error: "Please enter a valid active mobile number." };
  }

  return { valid: true, value: `+91${compact}`, error: null };
}

export function validateAndNormalizeEmail(raw) {
  if (typeof raw !== "string") {
    return { valid: false, value: "", error: "Please enter a valid email address." };
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    return { valid: false, value: "", error: "Please enter a valid email address." };
  }

  const atIndex = normalized.indexOf("@");
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (
    !local ||
    local.length > 64 ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..") ||
    domain.includes("..")
  ) {
    return { valid: false, value: "", error: "Please enter a valid email address." };
  }

  const labels = domain.split(".");
  const tld = labels[labels.length - 1];
  if (
    labels.length < 2 ||
    !/^[a-z]{2,}$/i.test(tld) ||
    labels.some((label) => !label || label.startsWith("-") || label.endsWith("-"))
  ) {
    return { valid: false, value: "", error: "Please enter a valid email address." };
  }

  if (domain === "rishihood.edu.in" || domain.endsWith(".rishihood.edu.in")) {
    return {
      valid: false,
      value: "",
      error: "Please use your personal email address instead of your Rishihood college email.",
    };
  }

  return { valid: true, value: normalized, error: null };
}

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
  const phoneCheck = validateAndNormalizeIndianMobile(customerPhone);
  const emailCheck = validateAndNormalizeEmail(customerEmail);
  const qty = Number(quantity);

  if (name.length < 2 || name.length > 120) {
    return "Please enter your full name (at least 2 characters).";
  }
  if (!phoneCheck.valid) {
    return phoneCheck.error;
  }
  if (!emailCheck.valid) {
    return emailCheck.error;
  }
  if (!Number.isInteger(qty) || qty < DOOM_SPECIAL_PRODUCT.minQuantity || qty > DOOM_SPECIAL_PRODUCT.maxQuantity) {
    return `Quantity must be a whole number between ${DOOM_SPECIAL_PRODUCT.minQuantity} and ${DOOM_SPECIAL_PRODUCT.maxQuantity}.`;
  }
  return null;
}
