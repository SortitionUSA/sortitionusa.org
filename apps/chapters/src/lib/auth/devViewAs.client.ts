// The testing banner's "view as" switcher (DevViewAs.astro): picking a view
// stores it in the cookie the middleware reads, locally only, and reloads.
const select = document.getElementById("dev-view-as") as HTMLSelectElement | null;
select?.addEventListener("change", () => {
  const name = select.dataset.cookie!;
  document.cookie = select.value
    ? `${name}=${select.value}; path=/; SameSite=Lax`
    : `${name}=; path=/; max-age=0`;
  location.reload();
});
