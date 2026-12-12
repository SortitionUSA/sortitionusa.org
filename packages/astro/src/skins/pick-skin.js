// TEMPORARY, for skin testing. Runs in <head>, after the default skin's stylesheet link and
// before first paint, so a picked skin replaces it without a flash: ?skin= first, then the last
// skin picked. A file rather than inline, so a strict script-src can allow it.
//
// A skin edited in the tester (SkinTester.astro) is picked by its id and saved in this browser
// under `storage`: the skin it was copied from, whose stylesheet it keeps, and the custom
// properties it sets over that on <html>, as an attribute because a strict style-src refuses an
// inline <style>. The tester redraws its logos once the page has loaded.
(() => {
  const { skins, base, storage } = document.currentScript.dataset;
  const builtIn = skins.split(" ");
  let saved;
  let custom = [];
  try {
    saved = localStorage.getItem("skin");
    custom = JSON.parse(localStorage.getItem(storage) ?? "[]");
  } catch {
    // Blocked storage only means the default skin shows.
  }
  if (!Array.isArray(custom)) custom = [];
  let own;
  const skin = [new URLSearchParams(location.search).get("skin"), saved].find((s) => {
    if (builtIn.includes(s)) return true;
    own = custom.find(
      (c) =>
        c.id === s &&
        builtIn.includes(c.base) &&
        Array.isArray(c.values) &&
        typeof c.fonts === "string" &&
        typeof c.favicon === "string",
    );
    return own;
  });
  if (!skin) return;
  const root = document.documentElement;
  root.dataset.skin = skin;
  document.getElementById("skin-css").href = `${base}${own ? own.base : skin}/skin.css`;
  // A page with a favicon of its own has no skin's to replace.
  const icon = document.getElementById("skin-icon");
  if (icon) icon.href = own ? own.favicon : `${base}${skin}/favicon.svg`;
  if (!own) return;
  for (const [name, value] of own.values) root.style.setProperty(name, value);
  const fonts = document.createElement("link");
  fonts.id = "custom-skin-fonts";
  fonts.rel = "stylesheet";
  fonts.href = own.fonts;
  document.head.append(fonts);
})();
