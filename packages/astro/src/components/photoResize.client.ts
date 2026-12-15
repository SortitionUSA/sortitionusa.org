/**
 * Shrinks the photo chosen in a form, such as /account's, before it is sent, so an avatar on
 * every page that names someone isn't a phone camera's whole picture. Within
 * `data-photo-edge` pixels on its longer side and `data-max-bytes`, a file is
 * sent as chosen; otherwise it is redrawn to fit and replaces the chosen file
 * in the input. The server still detects the type from the bytes and refuses
 * anything over the limit, which is all a browser without this script gets.
 *
 * A file the browser can't decode (HEIC, say, outside Safari) is left alone,
 * for the server to refuse by name. Upload is disabled while a photo is
 * being redrawn, so the original can't be sent in its place.
 */
export function shrinkPhotoOnChoose(inputId: string): void {
  const input = document.getElementById(inputId) as HTMLInputElement | null;
  if (!input) return;
  const edge = Number(input.dataset.photoEdge);
  const maxBytes = Number(input.dataset.maxBytes);
  const submit = input.form?.querySelector<HTMLButtonElement>('button[type="submit"]') ?? null;

  // Only the latest choice may replace the file or re-enable Upload: one
  // chosen while an earlier one is still being redrawn outlives it.
  let latest = 0;
  input.addEventListener("change", async () => {
    const choice = ++latest;
    const file = input.files?.[0];
    if (!file) {
      if (submit) submit.disabled = false;
      return;
    }
    if (submit) submit.disabled = true;
    try {
      const shrunk = await shrink(file, edge, maxBytes);
      if (shrunk && choice === latest) {
        const files = new DataTransfer();
        files.items.add(shrunk);
        input.files = files.files;
      }
    } catch {
      // Undecodable: sent as chosen, for the server to judge.
    } finally {
      if (submit && choice === latest) submit.disabled = false;
    }
  });
}

/** The file redrawn to fit, or null when it already does. */
async function shrink(file: File, edge: number, maxBytes: number): Promise<File | null> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height, edge);
  if (width === bitmap.width && height === bitmap.height && file.size <= maxBytes) {
    bitmap.close();
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  // WebP keeps a transparent background; a browser that can't encode it
  // answers PNG instead, which a photo is too heavy for, so JPEG then.
  const webp = await toBlob(canvas, "image/webp");
  const blob = webp?.type === "image/webp" ? webp : await toBlob(canvas, "image/jpeg");
  if (!blob) return null;
  const extension = blob.type === "image/webp" ? "webp" : "jpg";
  return new File([blob], `${file.name.replace(/\.[^.]*$/, "")}.${extension}`, { type: blob.type });
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

/** Width and height scaled down, never up, so the longer side is at most `edge`. */
export function fitWithin(width: number, height: number, edge: number): { width: number; height: number } {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
