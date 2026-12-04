/**
 * Server-side image type detection.
 *
 * The browser-supplied `File.type` is just a header in the multipart body and
 * is entirely attacker-controlled, so it is never trusted: the content type we
 * store (and later serve back) is derived from the bytes here instead. That
 * stops an operator from uploading `evil.html` with `Content-Type: text/html`
 * and having it served as an executable document from our own origin.
 *
 * SVG is deliberately absent from the allow-list — it is a script-bearing
 * format and would defeat the point of the check.
 */

export const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

/** Whether a stored object's type is one an upload could have been given — the only ones served inline. */
export function isAllowedImageType(type: string): type is AllowedImageType {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(type);
}

export interface DetectedImage {
  contentType: AllowedImageType;
  extension: string;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/**
 * Returns the detected type, or null when the bytes are not one of the
 * formats we accept. Detection is by magic number only.
 */
export function detectImageType(bytes: Uint8Array): DetectedImage | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { contentType: "image/png", extension: "png" };
  }
  // JPEG: FF D8 FF
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  // GIF: "GIF87a" or "GIF89a"
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38]) && (bytes[4] === 0x37 || bytes[4] === 0x39)) {
    return { contentType: "image/gif", extension: "gif" };
  }
  // WEBP: "RIFF" .... "WEBP"
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { contentType: "image/webp", extension: "webp" };
  }
  return null;
}

export type ImageValidationResult =
  { ok: true; bytes: Uint8Array; detected: DetectedImage } | { ok: false; error: string };

/** "5 MB", "512 KB": how a byte limit reads in a hint or an error. */
function byteSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${bytes / 1024 / 1024} MB` : `${bytes / 1024} KB`;
}

/** What a person is told about an image over `maxBytes`. */
export function tooLargeMessage(maxBytes: number): string {
  return `Image must be ${byteSize(maxBytes)} or smaller.`;
}

export async function validateImageUpload(
  file: File,
  maxBytes = MAX_IMAGE_BYTES,
): Promise<ImageValidationResult> {
  if (file.size > maxBytes) {
    return { ok: false, error: tooLargeMessage(maxBytes) };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectImageType(bytes);
  if (!detected) {
    return { ok: false, error: "Unsupported image format. Upload a PNG, JPEG, WebP, or GIF." };
  }

  return { ok: true, bytes, detected };
}
