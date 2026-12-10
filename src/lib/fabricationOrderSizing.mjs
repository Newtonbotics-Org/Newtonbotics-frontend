export const SIZING_MODES = Object.freeze({
  DEFAULT: "default",
  CUSTOM: "custom",
});

export const DEFAULT_SIZING_LABEL = "Default (Original Model Size)";
export const CUSTOM_SIZING_LABEL = "Custom Size";

export function validate3DPrintingSizing({ sizingMode = SIZING_MODES.DEFAULT, modelHeightCm } = {}) {
  const mode = sizingMode === SIZING_MODES.CUSTOM ? SIZING_MODES.CUSTOM : SIZING_MODES.DEFAULT;
  if (mode === SIZING_MODES.DEFAULT) {
    return {
      valid: true,
      sizingMode: SIZING_MODES.DEFAULT,
      modelHeightCm: undefined,
      error: null,
    };
  }

  const raw = String(modelHeightCm ?? "").trim();
  const parsed = Number(raw);
  if (!raw || !Number.isFinite(parsed) || parsed < 0.1 || parsed > 500) {
    return {
      valid: false,
      sizingMode: SIZING_MODES.CUSTOM,
      modelHeightCm: undefined,
      error: "Please enter a valid custom model height between 0.1 and 500 cm.",
    };
  }

  return {
    valid: true,
    sizingMode: SIZING_MODES.CUSTOM,
    modelHeightCm: parsed,
    error: null,
  };
}

export function build3DPrintingOrderPayload(form = {}) {
  const sizing = validate3DPrintingSizing({
    sizingMode: form.sizingMode,
    modelHeightCm: form.modelHeightCm,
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
  }

  return payload;
}
