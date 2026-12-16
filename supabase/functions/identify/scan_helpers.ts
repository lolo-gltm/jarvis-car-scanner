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
