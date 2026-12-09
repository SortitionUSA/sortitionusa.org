// A link to one assembly on the assemblies page's map: the page hands its hash to DWP's map,
// which opens the record with that id. Ids are the feed's own, which DWP keeps stable.
export const assemblyHref = (eventId: string) => `/assemblies#dwp=1&event=${encodeURIComponent(eventId)}`;
