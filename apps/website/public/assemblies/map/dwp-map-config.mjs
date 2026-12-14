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
  // Dots with a thin white rim, the selected one's three times as wide; one heading for the
  // list; and the shared layout's options: Total / In view pills, a removable chip for each
  // filter, cards that open from their arrow, and How to use and About as tabs beside Suggest.
  markerOutlines: "white",
  selectedOutline: 3,
  listHeading: "Events",
  countPills: true,
  filterChips: true,
  collapsedCards: true,
  infoTabs: { suggest: "Suggest" },
};
