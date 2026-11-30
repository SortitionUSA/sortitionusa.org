// TEMPORARY, for skin testing. Runs in <head>, after the default skin's stylesheet link and
// before first paint, so a picked skin replaces it without a flash: ?skin= first, then the last
// skin picked. A file rather than inline, so a strict script-src can allow it.
(() => {
  const { skins, base } = document.currentScript.dataset;
  let saved;
  try {
    saved = localStorage.getItem("skin");
  } catch {
    // Blocked storage only means the default skin shows.
  }
  const skin = [new URLSearchParams(location.search).get("skin"), saved].find((s) =>
    skins.split(" ").includes(s),
  );
  if (!skin) return;
  document.documentElement.dataset.skin = skin;
  document.getElementById("skin-css").href = `${base}${skin}/skin.css`;
  document.getElementById("skin-icon").href = `${base}${skin}/favicon.svg`;
})();
