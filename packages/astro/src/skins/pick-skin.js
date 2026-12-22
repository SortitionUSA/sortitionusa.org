// Runs in <head>, right after the default skin's stylesheet link, for someone who chose another
// skin (SkinChooser.astro). The chosen one's stylesheet goes over the default's, which sets the
// same names. It is written into the document because a browser holds the first paint only for a
// stylesheet its parser met: one a script adds, or an address a script changes, leaves the page
// showing unstyled until it loads. A file rather than inline, so a strict script-src can allow it.
(() => {
  const { skins, cookie } = document.currentScript.dataset;
  const chosen = document.cookie
    .split("; ")
    .find((pair) => pair.startsWith(`${cookie}=`))
    ?.slice(cookie.length + 1);
  // Only a skin's own name is ever written into the page.
  const skin = skins.split(" ").find((slug) => slug === chosen);
  const root = document.documentElement;
  if (!skin || skin === root.dataset.skin) return;
  root.dataset.skin = skin;
  document.write(`<link class="chosen-skin-css" rel="stylesheet" href="/skins/${skin}/skin.css">`);
  // A page with a favicon of its own has no skin's to replace.
  const icon = document.getElementById("skin-icon");
  if (icon) icon.href = `/skins/${skin}/favicon.svg`;

  // The logos, as the parser reaches each, before it is drawn.
  const draw = () => {
    for (const img of document.querySelectorAll(`img[data-skin-image]:not([src^="/skins/${skin}/"])`)) {
      img.src = `/skins/${skin}/${img.dataset.skinImage}`;
    }
  };
  const observer = new MutationObserver(draw);
  observer.observe(root, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => {
    draw();
    observer.disconnect();
  });
})();
