export const SIZING_MODES = Object.freeze({
  DEFAULT: "default",
  CUSTOM: "custom",
});

export const MAX_MODEL_DIMENSION_CM = 25;
export const MAX_MODEL_DIMENSION_MM = 250;
export const MIN_MODEL_DIMENSION_CM = 0.1;

export const DEFAULT_SIZING_LABEL = "Default (Original Model Size)";
export const CUSTOM_SIZING_LABEL = "Custom Size";

export function validateModelDimensions({ x, y, z, unit = "cm" } = {}) {
  const isMm = unit === "mm";
  const maxLimit = isMm ? MAX_MODEL_DIMENSION_MM : MAX_MODEL_DIMENSION_CM;
  const minLimit = isMm ? 1 : MIN_MODEL_DIMENSION_CM;
  const divisor = isMm ? 10 : 1;

  const parsed = {};
  for (const [axis, rawVal] of Object.entries({ x, y, z })) {
    const raw = String(rawVal ?? "").trim();
    const num = Number(raw);
    if (!raw || !Number.isFinite(num) || num < minLimit) {
      return {
        valid: false,
        dimensionsCm: null,
        error: `Please enter a valid positive ${axis.toUpperCase()} dimension (minimum ${minLimit} ${unit}).`,
      };
    }
    if (num > maxLimit) {
      return {
        valid: false,
        dimensionsCm: null,
        error: `Model ${axis.toUpperCase()} dimension exceeds the maximum allowed ${MAX_MODEL_DIMENSION_CM} cm (${MAX_MODEL_DIMENSION_MM} mm).`,
      };
    }
    parsed[axis] = Math.round((num / divisor) * 100) / 100;
  }

  return {
    valid: true,
    dimensionsCm: parsed,
    error: null,
  };
}

export function validate3DPrintingSizing({
  sizingMode = SIZING_MODES.DEFAULT,
  modelHeightCm,
  modelDimensionsCm,
  originalDimensionsMm,
} = {}) {
  const mode = sizingMode === SIZING_MODES.CUSTOM ? SIZING_MODES.CUSTOM : SIZING_MODES.DEFAULT;

  if (mode === SIZING_MODES.DEFAULT) {
    if (originalDimensionsMm && typeof originalDimensionsMm === "object") {
      const hasAny = ["x", "y", "z"].some((k) => String(originalDimensionsMm[k] ?? "").trim() !== "");
      if (hasAny) {
        const mmCheck = validateModelDimensions({ ...originalDimensionsMm, unit: "mm" });
        if (!mmCheck.valid) {
          return {
            valid: false,
            sizingMode: SIZING_MODES.DEFAULT,
            modelHeightCm: undefined,
            modelDimensionsCm: undefined,
            error: mmCheck.error,
          };
        }
        return {
          valid: true,
          sizingMode: SIZING_MODES.DEFAULT,
          modelHeightCm: undefined,
          modelDimensionsCm: mmCheck.dimensionsCm,
          error: null,
        };
      }
    }
    return {
      valid: true,
      sizingMode: SIZING_MODES.DEFAULT,
      modelHeightCm: undefined,
      modelDimensionsCm: undefined,
      error: null,
    };
  }

  if (modelDimensionsCm && typeof modelDimensionsCm === "object") {
    const cmCheck = validateModelDimensions({ ...modelDimensionsCm, unit: "cm" });
    if (!cmCheck.valid) {
      return {
        valid: false,
        sizingMode: SIZING_MODES.CUSTOM,
        modelHeightCm: undefined,
        modelDimensionsCm: undefined,
        error: cmCheck.error,
      };
    }
    return {
      valid: true,
      sizingMode: SIZING_MODES.CUSTOM,
      modelHeightCm: cmCheck.dimensionsCm.z,
      modelDimensionsCm: cmCheck.dimensionsCm,
      error: null,
    };
  }

  const raw = String(modelHeightCm ?? "").trim();
  const parsed = Number(raw);
  if (!raw || !Number.isFinite(parsed) || parsed < MIN_MODEL_DIMENSION_CM || parsed > MAX_MODEL_DIMENSION_CM) {
    return {
      valid: false,
      sizingMode: SIZING_MODES.CUSTOM,
      modelHeightCm: undefined,
      modelDimensionsCm: undefined,
      error: `Please enter a valid custom model height between ${MIN_MODEL_DIMENSION_CM} and ${MAX_MODEL_DIMENSION_CM} cm (${MAX_MODEL_DIMENSION_MM} mm).`,
    };
  }

  return {
    valid: true,
    sizingMode: SIZING_MODES.CUSTOM,
    modelHeightCm: parsed,
    modelDimensionsCm: undefined,
    error: null,
  };
}

export function build3DPrintingOrderPayload(form = {}) {
  const hasCustomAxes =
    form.sizingMode === SIZING_MODES.CUSTOM &&
    (form.dimensionX !== undefined || form.dimensionY !== undefined || form.dimensionZ !== undefined);

  const sizing = validate3DPrintingSizing({
    sizingMode: form.sizingMode,
    modelHeightCm: form.modelHeightCm,
    modelDimensionsCm: hasCustomAxes
      ? { x: form.dimensionX, y: form.dimensionY, z: form.dimensionZ }
      : form.modelDimensionsCm,
    originalDimensionsMm: form.originalDimensionsMm,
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
    if (sizing.modelDimensionsCm) {
      payload.modelDimensionsCm = sizing.modelDimensionsCm;
    }
  } else if (sizing.sizingMode === SIZING_MODES.DEFAULT && sizing.valid && form.originalDimensionsMm) {
    const mm = form.originalDimensionsMm;
    if (["x", "y", "z"].some((k) => String(mm[k] ?? "").trim() !== "")) {
      payload.modelDimensionsMm = {
        x: Number(mm.x),
        y: Number(mm.y),
        z: Number(mm.z),
      };
    }
  }

  return payload;
}
