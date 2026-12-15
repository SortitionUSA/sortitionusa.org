import { randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { PHOTO_EDGE } from "@sortitionusa/astro/components/portrait";
import { chapterContext, fetchAsTenant, originFor, signupAs } from "./helpers";

// Eight bytes is a whole PNG as far as the upload path is concerned: the type
// is detected by magic number alone (src/lib/r2/imageType.ts).
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A portrait loads its photo through /cdn-cgi/image/<options>/ (portraitSrc): the photo as stored, from that. */
const TRANSFORMED =
  /^\/cdn-cgi\/image\/width=\d+,height=\d+,fit=cover,gravity=[\d.]+x[\d.]+,format=auto,onerror=redirect(\/.+)$/;
function storedPhoto(src: string | null): string {
  const stored = TRANSFORMED.exec(src ?? "")?.[1];
  expect(stored, `${src} is a transformation URL`).toBeDefined();
  return stored!;
}

test("a photo uploaded on /account is your avatar in the header, and a silhouette stands in without one", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await signupAs(page, "avatar-check@example.com", "/signup");

  // Every chapter page's header leads to the account, by the avatar: your own picture of yourself,
  // a Lotty Dot's silhouette until you add a photo.
  await page.goto("/");
  const headerAvatar = page.locator(".site-header .account-menu summary .portrait");
  await expect(headerAvatar.locator(".silhouette")).toHaveCount(1);

  await page.goto("/account");
  const accountAvatar = page.locator(".photo-card .portrait");
  await expect(accountAvatar.locator(".silhouette")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);

  await page.setInputFiles("#photo", { name: "me.html", mimeType: "text/html", buffer: PNG_SIGNATURE });
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved.");

  // The render answering the upload shows it, rather than the session's
  // snapshot from before the save.
  const photo = accountAvatar.locator("img");
  await expect(photo).toHaveAttribute("src", /\/photos\/users\/[0-9a-f-]+\.png$/);
  const src = storedPhoto(await photo.getAttribute("src"));
  const served = await fetchAsTenant(context, "dc", src);
  expect(served.status()).toBe(200);
  // Typed from its bytes, not from what the browser claimed.
  expect(served.headers()["content-type"]).toBe("image/png");

  await page.goto("/");
  expect(storedPhoto(await headerAvatar.locator("img").getAttribute("src"))).toBe(src);

  await page.goto("/account");
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved.");
  await expect(accountAvatar.locator(".silhouette")).toHaveCount(1);
  // A removed upload is deleted, not merely unlinked.
  expect((await fetchAsTenant(context, "dc", src)).status()).toBe(404);

  await context.close();
});

/** A real `size`-pixel square PNG of noise: too big to send, in bytes and pixels, and incompressible. */
function noisePng(size: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const rows = Buffer.concat(
    Array.from({ length: size }, () => Buffer.concat([Buffer.from([0]), randomBytes(size * 3)])),
  );
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

test("a large photo is shrunk in the browser before it's sent, and refused without JavaScript", async ({
  browser,
}) => {
  const big = noisePng(1024);
  expect(big.length).toBeGreaterThan(512 * 1024);

  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await signupAs(page, "avatar-shrink@example.com", "/signup");
  await page.goto("/account");
  await page.setInputFiles("#photo", { name: "camera.png", mimeType: "image/png", buffer: big });
  const upload = page.getByRole("button", { name: "Upload" });
  await expect(upload).toBeEnabled();
  await upload.click();
  await expect(page.locator("p[role=status]")).toContainText("Saved.");

  // Drawn through the transformation, which wrangler's stand-in runs as Cloudflare would: cropped
  // square and shrunk to the large portrait's PHOTO_EDGE.
  const portrait = page.locator(".photo-card .portrait img");
  await expect
    .poll(() => portrait.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
    .toEqual([PHOTO_EDGE.large, PHOTO_EDGE.large]);

  const src = storedPhoto(await portrait.getAttribute("src"));
  expect(src).toMatch(/\.(webp|jpg)$/);
  const served = await fetchAsTenant(context, "dc", src);
  expect(served.status()).toBe(200);
  expect((await served.body()).length).toBeLessThan(512 * 1024);
  await page.goto(originFor("dc") + src);
  const { width, height } = await page.evaluate(() => {
    const img = document.querySelector("img")!;
    return { width: img.naturalWidth, height: img.naturalHeight };
  });
  expect({ width, height }).toEqual({ width: 512, height: 512 });
  await context.close();

  // A photo over the limit from a browser that runs no script reaches the
  // server whole. Under the 1 MB Astro reads an action's body up to: wrangler
  // dev's proxy dies answering a body it hasn't read, which production doesn't.
  const heavy = noisePng(480);
  expect(heavy.length).toBeGreaterThan(512 * 1024);
  expect(heavy.length).toBeLessThan(1000 * 1000);
  const noScript = await browser.newContext({
    baseURL: originFor("dc"),
    javaScriptEnabled: false,
  });
  const plain = await noScript.newPage();
  await signupAs(plain, "avatar-noscript@example.com", "/signup");
  await plain.goto("/account");
  await plain.setInputFiles("#photo", { name: "camera.png", mimeType: "image/png", buffer: heavy });
  await plain.getByRole("button", { name: "Upload" }).click();
  await expect(plain.locator("p[role=alert]")).toContainText("Image must be 512 KB or smaller.");
  await noScript.close();
});
