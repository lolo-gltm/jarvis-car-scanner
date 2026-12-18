import {
  decodeJpegDataUrl,
  fitScanJson,
  MAX_STORED_IMAGE_BYTES,
  sha256Hex,
} from "./scan_helpers.ts";

Deno.test("decodeJpegDataUrl accepts a JPEG data URL", () => {
  const marker = String.fromCharCode(0xff, 0xd8, 0xff, 0xd9);
  const bytes = decodeJpegDataUrl("data:image/jpeg;base64," + btoa(marker));
  if (bytes.length !== 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("JPEG bytes were not decoded correctly");
  }
});

Deno.test("decodeJpegDataUrl rejects other MIME types and malformed data", () => {
  for (const value of [
    "data:image/png;base64,YWJj",
    "data:image/jpeg;base64,not base64!",
    null,
    123,
  ]) {
    let rejected = false;
    try {
      decodeJpegDataUrl(value);
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("Invalid image data was accepted");
  }
});

Deno.test("decodeJpegDataUrl rejects files above the private bucket limit", () => {
  const raw = String.fromCharCode(0xff, 0xd8, 0xff) + "a".repeat(MAX_STORED_IMAGE_BYTES);
  let rejected = false;
  try {
    decodeJpegDataUrl("data:image/jpeg;base64," + btoa(raw));
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error("Oversized image was accepted");
});

Deno.test("sha256Hex returns the known SHA-256 digest for abc", async () => {
  const bytes = new TextEncoder().encode("abc");
  const result = await sha256Hex(bytes);
  if (result !== "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") {
    throw new Error("Unexpected SHA-256 digest: " + result);
  }
});

Deno.test("fitScanJson preserves small records", () => {
  const record = { schema_version: "jcs_scan_v1", openrouter_response: { content: "ok" } };
  const fitted = fitScanJson(record);
  if (fitted.openrouter_response.content !== "ok") throw new Error("Small content changed");
});

Deno.test("fitScanJson truncates oversized model output before the database limit", () => {
  const record = {
    schema_version: "jcs_scan_v1",
    openrouter_response: { content: "x".repeat(20_000) },
  };
  const fitted = fitScanJson(record, 2_000);
  if (new TextEncoder().encode(JSON.stringify(fitted)).byteLength > 2_000) {
    throw new Error("Fitted JSON is still too large");
  }
  const response = fitted.openrouter_response as Record<string, unknown>;
  if (response.content_truncated !== true) throw new Error("Truncation was not recorded");
});

Deno.test("calibrateCandidates limita 0.95 sin logo y marca ambigüedad entre marcas", async () => {
  const { calibrateCandidates } = await import("./scan_helpers.ts");
  const list = [
    { make: "Nissan", model: "Frontier", confidence: 0.95, visual_cues: ["Emblema en la llanta"] },
    { make: "Volkswagen", model: "Amarok", confidence: 0.7, visual_cues: ["logo no legible"] },
  ];
  const result = calibrateCandidates(list, 1);
  if (list[0].confidence !== 0.8) throw new Error("debe limitar a 0.8 con una sola foto");
  if (!result.ambiguous_brand) throw new Error("debe marcar marcas ambiguas");
});

Deno.test("calibrateCandidates sin evidencia de marca no supera 0.7", async () => {
  const { calibrateCandidates } = await import("./scan_helpers.ts");
  const list = [{ make: "Ford", model: "Ranger", confidence: 0.9, visual_cues: ["silueta de pickup"] }];
  calibrateCandidates(list, 3);
  if (list[0].confidence !== 0.7) throw new Error("debe limitar a 0.7 sin evidencia");
});
