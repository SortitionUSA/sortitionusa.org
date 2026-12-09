// This site's settings for DWP's map renderer, which reads them as its defaults
// (scripts/fetch-dwp-map.mjs copies in the rest). The feed is DWP's, shared with their own
// copy of the map.
export default {
  manifestURL: "https://democracywithoutpoliticians.org/democracy-without-politicians/dwp-feed/manifest.json",
  title: "Sortition in Practice",
  home: "/",
  homeLabel: "Sortition USA",
  // DWP hasn't cleared the feed's photos for reuse.
  showPhotos: false,
  // This site's layout: dots without outlines, a pill for each count in place of the "Show
  // events in this view" buttons, event cards closed to their titles, and the how-to, About
  // and Suggest as tabs.
  markerOutlines: false,
  countPills: true,
  collapsedCards: true,
  infoTabs: true,
};
