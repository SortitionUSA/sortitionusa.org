// Where the old Squarespace site's addresses go, as Astro's `redirects` (astro.config.mjs).
// Addresses both sites use, such as /about and /donate, need no entry;
// its news goes by src/pages/latestnews/[...post].ts, and its second store (/store-1) by
// src/pages/store-1/[...path].ts.
import { SQUARESPACE } from "../../packages/astro/src/organization/squarespace.ts";

// Temporary, so that a browser doesn't hold on to it once the page has a place here.
const onSquarespace = (path) => ({ status: 302, destination: `${SQUARESPACE}${path}` });

/** @type {Record<string, import("astro").RedirectConfig>} */
export const oldPages = {
  "/home": "/",
  "/learn": "/assemblies",
  "/learn-2": "/assemblies",
  "/learn-1": "/sortition",
  "/learn-page": "/sortition",
  "/learn-sortition": "/sortition",
  "/vselections": "/sortition",
  "/faqs-4-1": "/sortition",
  "/education-resources": "/library",
  "/newsletter": "/subscribe#newsletter",
  "/members-1": "/join",
  "/chicago": "/chapters",
  "/local-chapter-quick-start": "/chapters#new-chapter",
  "/sponsorchapter": "/chapters#sponsor",
  "/sponsorchapter-payment": "/chapters#sponsor",
  "/more-sortition-organizations-1": "/ecosystem",

  "/zines": onSquarespace("/zines"),
};
