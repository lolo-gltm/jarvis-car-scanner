// JARVIS Car Scanner · utilidades puras de captura
(() => {
  "use strict";

  function canCapture(captureCount, maxCaptures, videoReady) {
    return Number.isInteger(captureCount) &&
      Number.isInteger(maxCaptures) &&
      captureCount >= 0 &&
      maxCaptures > 0 &&
      captureCount < maxCaptures &&
      videoReady === true;
  }

  function imageSize(width, height, maxSide = 1600) {
    const w = Number(width);
    const h = Number(height);
    const limit = Number(maxSide);
    if (![w, h, limit].every(Number.isFinite) || w <= 0 || h <= 0 || limit <= 0) {
      throw new RangeError("Dimensiones de imagen inválidas");
    }
    const scale = Math.min(1, limit / Math.max(w, h));
    return Object.freeze({
      width: Math.max(1, Math.round(w * scale)),
      height: Math.max(1, Math.round(h * scale))
    });
  }

  window.JCS_SCANNER_CORE = Object.freeze({ canCapture, imageSize });
})();
