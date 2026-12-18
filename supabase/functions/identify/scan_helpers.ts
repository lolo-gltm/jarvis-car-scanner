export const JPEG_DATA_URL_PREFIX = "data:image/jpeg;base64,";
export const MAX_STORED_IMAGE_BYTES = 1_900_000;

export function decodeJpegDataUrl(value: unknown): Uint8Array {
  if (typeof value !== "string" || !value.startsWith(JPEG_DATA_URL_PREFIX)) {
    throw new Error("imagen_invalida");
  }
  const encoded = value.slice(JPEG_DATA_URL_PREFIX.length);
  if (!encoded || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new Error("imagen_invalida");
  }

  let binary: string;
  try {
    binary = atob(encoded);
  } catch {
    throw new Error("imagen_invalida");
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  if (
    bytes.length < 4 ||
    bytes.length > MAX_STORED_IMAGE_BYTES ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff
  ) {
    throw new Error("imagen_invalida");
  }
  return bytes;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function fitScanJson<T extends Record<string, unknown>>(input: T, maxBytes = 46_000): T {
  const record = JSON.parse(JSON.stringify(input)) as T;
  const response = record.openrouter_response as Record<string, unknown> | undefined;
  let content = typeof response?.content === "string" ? response.content : "";
  let encoded = new TextEncoder().encode(JSON.stringify(record));

  while (encoded.byteLength > maxBytes && content.length > 256 && response) {
    content = content.slice(0, Math.floor(content.length * 0.65));
    response.content = content;
    response.content_truncated = true;
    encoded = new TextEncoder().encode(JSON.stringify(record));
  }

  if (encoded.byteLength > maxBytes) throw new Error("registro_demasiado_grande");
  return record;
}

export interface CalibratableCandidate {
  make: string;
  model: string;
  confidence: number;
  visual_cues: string[];
}

const BRAND_EVIDENCE = /(logo|logotipo|emblema|insignia|badge|letras|texto|inscripci[oó]n|parrilla)/i;
const NOT_LEGIBLE = /(no legible|ilegible|no se lee|no visible|no se ve)/i;

// Los modelos de visión gratuitos suelen declarar 0.95 sin evidencia. Esta función
// limita la confianza según la cantidad de fotos y la evidencia de marca citada,
// y avisa cuando las dos primeras opciones son de marcas distintas y cercanas.
export function calibrateCandidates(candidates: CalibratableCandidate[], photoCount: number) {
  const notes: string[] = [];
  const cap = photoCount <= 1 ? 0.8 : 0.9;
  for (const c of candidates) {
    const original = c.confidence;
    const hasBrandEvidence = c.visual_cues.some((cue) => BRAND_EVIDENCE.test(cue) && !NOT_LEGIBLE.test(cue));
    const limit = hasBrandEvidence ? cap : Math.min(cap, 0.7);
    if (c.confidence > limit) c.confidence = limit;
    if (c.confidence < original) {
      notes.push(`Confianza de ${c.make} ${c.model} limitada de ${Math.round(original * 100)}% a ${Math.round(c.confidence * 100)}% por falta de evidencia de marca o de vistas.`.trim());
    }
  }
  candidates.sort((a, b) => b.confidence - a.confidence);
  const [first, second] = candidates;
  const ambiguousBrand = Boolean(
    first && second &&
      first.make.trim().toLowerCase() !== second.make.trim().toLowerCase() &&
      first.confidence - second.confidence < 0.2,
  );
  if (ambiguousBrand) notes.push("Las dos primeras opciones son de marcas distintas y con confianza cercana: confirmá la marca con el logo, la parrilla o el portón.");
  return { photo_count: photoCount, ambiguous_brand: ambiguousBrand, notes };
}
