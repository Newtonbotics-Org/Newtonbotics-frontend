export const ENGRAVING_UNIT_PRICE = 80;
export const MAX_ENGRAVING_IMAGES = 20;
export const MAX_ENGRAVING_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ENGRAVING_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

export const ALLOWED_ENGRAVING_EXTENSIONS = /\.(png|jpe?g|webp|gif|svg)$/i;

export function validateEngravingFile(file) {
  if (!file || typeof file.name !== "string") {
    return "Invalid file selected.";
  }
  const hasAllowedMime = file.type && ALLOWED_ENGRAVING_MIME_TYPES.has(file.type.toLowerCase());
  const hasAllowedExt = ALLOWED_ENGRAVING_EXTENSIONS.test(file.name.trim());
  if (!hasAllowedMime && !hasAllowedExt) {
    return `Unsupported file "${file.name}". Please upload PNG, JPG, WEBP, GIF, or SVG images.`;
  }
  if (typeof file.size === "number" && file.size > MAX_ENGRAVING_FILE_BYTES) {
    return `"${file.name}" exceeds the 10 MB size limit.`;
  }
  if (typeof file.size === "number" && file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  return null;
}

export function normalizeEngravingQuantity(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1) {
    return 1;
  }
  return Math.min(1000, num);
}

export function calculateEngravingTotals(engravingImages = []) {
  if (!Array.isArray(engravingImages) || engravingImages.length === 0) {
    return { items: [], totalQuantity: 0, totalAmount: 0 };
  }

  let totalQuantity = 0;
  const items = engravingImages.map((item) => {
    const qty = normalizeEngravingQuantity(item.quantity);
    const lineTotal = qty * ENGRAVING_UNIT_PRICE;
    totalQuantity += qty;
    return {
      ...item,
      quantity: qty,
      unitPrice: ENGRAVING_UNIT_PRICE,
      lineTotal,
    };
  });

  return {
    items,
    totalQuantity,
    totalAmount: totalQuantity * ENGRAVING_UNIT_PRICE,
  };
}

export function isValidHttpUrl(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
