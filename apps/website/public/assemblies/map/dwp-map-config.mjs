// This site's settings for DWP's map renderer, which reads them as its defaults
// (scripts/fetch-dwp-map.mjs copies in the rest). The feed is DWP's, shared with their own
// copy of the map.
export default {
  manifestURL: "https://democracywithoutpoliticians.org/democracy-without-politicians/dwp-feed/manifest.json",
  title: "Assemblies map",
  // The page has its own "Assemblies map" heading, so the map leaves out its h1.
  showTitle: false,
  home: "/",
  homeLabel: "Sortition USA",
  // DWP hasn't cleared the feed's photos for reuse.
  showPhotos: false,
  // This site's layout: dots with a thin white rim, one list heading, a pill for each count
  // in place of the "Show events in this view" buttons and the result count, a removable chip
  // for each filter that's on, event cards closed to their titles, and the how-to and About as
  // tabs beside a link to the suggestion form.
  markerOutlines: "white",
  // The selected dot's border three times as wide.
  selectedOutline: 3,
  listHeading: "Events",
  menuLabels: { power: "Power/results", comparison: "Other" },
  // An "All" choice in When; its default, Past & underway, shows as a chip that clears to All.
  whenAll: true,
  countPills: true,
  filterChips: true,
  collapsedCards: true,
  infoTabs: { suggest: "Suggest" },
  // The legend's terms, and what each means, at the top of About.
  legend: {
    local: {
      label: "Local",
      about: "An assembly for a city, town or other municipality. The dot marks where it met.",
    },
    standing: {
      label: "Standing/recurring",
      about:
        "A permanent or regularly recurring body chosen by lottery that has been active recently. Its dot takes the place of a local or venue dot, and its card says what it is doing now.",
    },
    venue: {
      label: "Venue for nonlocal",
      about:
        "Where an assembly with a wider remit met, when that is known: a regional, national or international assembly, or one held by a university or other institution. It marks the meeting place, not the area the assembly covered.",
    },
    regional: {
      label: "Regional",
      about: "The state, province, county or other region an assembly covered.",
    },
    national: { label: "National", about: "The country a national assembly covered." },
  },
};
