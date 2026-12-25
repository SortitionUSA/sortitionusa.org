/**
 * Saves a logo as a PNG, drawn from its SVG in the browser, so no second copy of each logo is kept.
 * A logo's words are outlines, so the drawing needs no font.
 */
const LONGEST_SIDE = 2000;

async function savePng(src: string, name: string) {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`${src} answered ${response.status}`);
  const svg = new DOMParser().parseFromString(await response.text(), "image/svg+xml").documentElement;
  const [, , width = 0, height = 0] = svg.getAttribute("viewBox")!.split(" ").map(Number);
  const scale = LONGEST_SIDE / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  // Its size stated, since a browser may draw an SVG without one small and scale it up blurred.
  svg.setAttribute("width", String(canvas.width));
  svg.setAttribute("height", String(canvas.height));

  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = name;
  link.click();
}

for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-logo]")) {
  button.addEventListener("click", () => savePng(button.dataset.logo!, button.dataset.name!));
}
