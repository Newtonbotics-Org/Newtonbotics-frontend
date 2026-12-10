export const SIZING_MODES = Object.freeze({
  DEFAULT: "default",
  CUSTOM: "custom",
});

export const MAX_MODEL_HEIGHT_CM = 25;
export const MAX_MODEL_HEIGHT_MM = 250;
export const MIN_MODEL_HEIGHT_CM = 0.1;

export const DEFAULT_SIZING_LABEL = "Default (Original Model Size)";
export const CUSTOM_SIZING_LABEL = "Custom Size";

export function validateModelHeight({ height, unit = "cm" } = {}) {
  const isMm = unit === "mm";
  const maxLimit = isMm ? MAX_MODEL_HEIGHT_MM : MAX_MODEL_HEIGHT_CM;
  const minLimit = isMm ? 1 : MIN_MODEL_HEIGHT_CM;
  const divisor = isMm ? 10 : 1;

  const raw = String(height ?? "").trim();
  const num = Number(raw);
  if (!raw || !Number.isFinite(num) || num < minLimit) {
    return {
      valid: false,
      heightCm: undefined,
      error: `Please enter a valid positive height (minimum ${minLimit} ${unit}).`,
    };
  }
  if (num > maxLimit) {
    return {
      valid: false,
      heightCm: undefined,
      error: `Model height cannot exceed ${MAX_MODEL_HEIGHT_CM} cm (${MAX_MODEL_HEIGHT_MM} mm).`,
    };
  }

  return {
    valid: true,
    heightCm: Math.round((num / divisor) * 100) / 100,
    error: null,
  };
}

export function calculateProportionalDimensions({ originalWidthMm, originalDepthMm, originalHeightMm, targetHeightCm } = {}) {
  const origW = Number(originalWidthMm);
  const origD = Number(originalDepthMm);
  const origH = Number(originalHeightMm);
  const targetH = Number(targetHeightCm);

  if (
    !Number.isFinite(origW) || origW <= 0 ||
    !Number.isFinite(origD) || origD <= 0 ||
    !Number.isFinite(origH) || origH <= 0 ||
    !Number.isFinite(targetH) || targetH <= 0 || targetH > MAX_MODEL_HEIGHT_CM
  ) {
    return null;
  }

  const targetHeightMm = targetH * 10;
  const scale = targetHeightMm / origH;
  return {
    scale,
    widthCm: Math.round(((origW * scale) / 10) * 100) / 100,
    depthCm: Math.round(((origD * scale) / 10) * 100) / 100,
    heightCm: targetH,
  };
}

export function validate3DPrintingSizing({
  sizingMode = SIZING_MODES.DEFAULT,
  modelHeightCm,
  originalHeightMm,
} = {}) {
  const mode = sizingMode === SIZING_MODES.CUSTOM ? SIZING_MODES.CUSTOM : SIZING_MODES.DEFAULT;

  if (mode === SIZING_MODES.DEFAULT) {
    if (originalHeightMm !== undefined && originalHeightMm !== null && String(originalHeightMm).trim() !== "") {
      const mmCheck = validateModelHeight({ height: originalHeightMm, unit: "mm" });
      if (!mmCheck.valid) {
        return {
          valid: false,
          sizingMode: SIZING_MODES.DEFAULT,
          modelHeightCm: undefined,
          error: mmCheck.error,
        };
      }
    }
    return {
      valid: true,
      sizingMode: SIZING_MODES.DEFAULT,
      modelHeightCm: undefined,
      error: null,
    };
  }

  const cmCheck = validateModelHeight({ height: modelHeightCm, unit: "cm" });
  if (!cmCheck.valid) {
    return {
      valid: false,
      sizingMode: SIZING_MODES.CUSTOM,
      modelHeightCm: undefined,
      error: cmCheck.error,
    };
  }

  return {
    valid: true,
    sizingMode: SIZING_MODES.CUSTOM,
    modelHeightCm: cmCheck.heightCm,
    error: null,
  };
}

export function build3DPrintingOrderPayload(form = {}) {
  const sizing = validate3DPrintingSizing({
    sizingMode: form.sizingMode,
    modelHeightCm: form.modelHeightCm,
    originalHeightMm: form.originalHeightMm,
  });

  const payload = {
    customerName: String(form.customerName || "").trim(),
    customerPhone: String(form.customerPhone || "").trim(),
    customerEmail: String(form.customerEmail || "").trim(),
    serviceType: "3d_printing",
    modelName: String(form.modelName || "").trim(),
    modelUrl: String(form.modelUrl || "").trim(),
    sizingMode: sizing.sizingMode,
    colourCount: Number(form.colourCount || 1),
    selectedColours: Array.isArray(form.selectedColours) ? form.selectedColours : [],
    modelNotes: String(form.modelNotes || "").trim(),
    additionalInstructions: String(form.additionalInstructions || "").trim(),
  };

  if (sizing.sizingMode === SIZING_MODES.CUSTOM && sizing.valid) {
    payload.modelHeightCm = sizing.modelHeightCm;
  } else if (
    sizing.sizingMode === SIZING_MODES.DEFAULT &&
    sizing.valid &&
    form.originalHeightMm !== undefined &&
    form.originalHeightMm !== null &&
    String(form.originalHeightMm).trim() !== ""
  ) {
    payload.originalHeightMm = Number(form.originalHeightMm);
  }

  return payload;
}
