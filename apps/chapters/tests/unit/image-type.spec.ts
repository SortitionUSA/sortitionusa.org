import { describe, expect, it } from "vitest";
import {
  detectImageType,
  validateImageUpload,
  MAX_IMAGE_BYTES,
} from "@sortitionusa/accounts/accounts/imageType";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const GIF87 = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x37, 0x61, 0x01]);
const GIF89 = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01]);
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
]);

function file(bytes: Uint8Array, name: string, type: string): File {
  return new File([bytes as unknown as BlobPart], name, { type });
}

describe("detectImageType", () => {
  it("recognizes the allowed raster formats", () => {
    expect(detectImageType(PNG)).toEqual({ contentType: "image/png", extension: "png" });
    expect(detectImageType(JPEG)).toEqual({ contentType: "image/jpeg", extension: "jpg" });
    expect(detectImageType(GIF87)).toEqual({ contentType: "image/gif", extension: "gif" });
    expect(detectImageType(GIF89)).toEqual({ contentType: "image/gif", extension: "gif" });
    expect(detectImageType(WEBP)).toEqual({ contentType: "image/webp", extension: "webp" });
  });

  it("rejects HTML, SVG, and other script-bearing payloads", () => {
    const encode = (s: string) => new TextEncoder().encode(s);
    expect(detectImageType(encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(detectImageType(encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))).toBeNull();
    expect(detectImageType(encode("GIF"))).toBeNull();
    expect(detectImageType(new Uint8Array([]))).toBeNull();
  });

  it("rejects a RIFF container that is not WEBP", () => {
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]);
    expect(detectImageType(wav)).toBeNull();
  });
});

describe("validateImageUpload", () => {
  it("ignores the client-supplied Content-Type and trusts the bytes", async () => {
    // A real PNG mislabelled as HTML is still stored as an image...
    const mislabelled = await validateImageUpload(file(PNG, "x.html", "text/html"));
    expect(mislabelled.ok).toBe(true);
    if (mislabelled.ok) expect(mislabelled.detected.contentType).toBe("image/png");

    // ...and HTML claiming to be a PNG is rejected outright.
    const disguised = await validateImageUpload(
      file(new TextEncoder().encode("<script>alert(1)</script>"), "photo.png", "image/png"),
    );
    expect(disguised.ok).toBe(false);
  });

  it("rejects files over the size cap", async () => {
    const oversized = new Uint8Array(MAX_IMAGE_BYTES + 1);
    oversized.set(PNG.slice(0, 8), 0);
    const result = await validateImageUpload(file(oversized, "big.png", "image/png"));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("5 MB");
  });
});
