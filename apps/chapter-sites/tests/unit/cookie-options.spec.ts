import { describe, expect, it } from "vitest";
import {
  crossSubdomainCookie,
  hostOnlyCookie,
  type CookieAttributes,
} from "../../src/lib/auth/cookieOptions";

/**
 * Cookie policy, asserted where it can be read at a glance. A browser enforces
 * the prefix rules below and the e2e suite exercises them for real (it serves
 * https for exactly that reason), but it can only ever tell you that today's
 * cookies work — not that a `Domain` added tomorrow would silently stop the
 * session cookie from being stored at all. Treat a change here as a change to
 * production cookie policy.
 */

const ROOT = "sortitionusa.org";
const GLOBAL_HOST = `local.${ROOT}`;

/**
 * Every cookie the app issues, by the name the browser sees. Adding one here
 * is how it gets checked against the prefix rules below.
 */
const COOKIES: { name: string; attributes: CookieAttributes }[] = [
  { name: "__Host-session", attributes: hostOnlyCookie({ path: "/", maxAgeSeconds: 2_592_000 }) },
  {
    name: "__Host-remembered_browser",
    attributes: hostOnlyCookie({ path: "/", maxAgeSeconds: 34_560_000 }),
  },
  { name: "__Host-sso_aligned", attributes: hostOnlyCookie({ path: "/", maxAgeSeconds: 34_560_000 }) },
  {
    name: "__Secure-sso_align_ticket",
    attributes: hostOnlyCookie({ path: "/api/auth/sso", maxAgeSeconds: 180 }),
  },
  {
    name: "__Secure-sso_hint",
    attributes: crossSubdomainCookie({ host: GLOBAL_HOST, rootDomain: ROOT, path: "/" }),
  },
  {
    name: "__Secure-sso_handoff_nonce_abc",
    attributes: crossSubdomainCookie({
      host: GLOBAL_HOST,
      rootDomain: ROOT,
      path: "/api/auth/sso",
    }),
  },
];

describe("the cookie prefixes are backed by the attributes they promise", () => {
  // A browser silently refuses to store a cookie whose name claims a prefix
  // its attributes don't earn — and a dropped session cookie is a total
  // authentication outage, not a degradation. These rules are cheap to check
  // here and expensive to discover in production.
  it.each(COOKIES)("$name", ({ name, attributes }) => {
    expect(attributes.secure, "every cookie we set is Secure").toBe(true);

    if (name.startsWith("__Host-")) {
      expect(attributes.path, `${name} must be Path=/`).toBe("/");
      expect(attributes, `${name} must carry no Domain`).not.toHaveProperty("domain");
    } else {
      // The only reason to settle for __Secure- is needing something __Host-
      // forbids: a Domain, or a path other than "/".
      expect(name.startsWith("__Secure-"), `${name} should carry a prefix`).toBe(true);
      const needsDomain = "domain" in attributes;
      const needsPath = attributes.path !== "/";
      expect(needsDomain || needsPath, `${name} could be __Host-`).toBe(true);
    }
  });
});

describe("clearing a prefixed cookie", () => {
  it("has to satisfy the same rules as setting it", () => {
    // The prefix rules apply to every Set-Cookie for that name, deletions
    // included. A delete missing `Secure` or `Path=/` is rejected and the
    // cookie stays — a logout that looks like it worked and didn't. The
    // deletion path therefore reuses the same builder rather than passing a
    // hand-written `{ path: "/" }`.
    const clearing = hostOnlyCookie({ path: "/" });
    expect(clearing.secure).toBe(true);
    expect(clearing.path).toBe("/");
    expect(clearing).not.toHaveProperty("domain");
  });
});

describe("cookies a deployment issues", () => {
  it("gives the session cookie no Domain, so it cannot leave its host", () => {
    // The pivot the whole tenancy model hangs off: a session minted for one
    // chapter must be inert on every other. A `domain` key appearing here
    // would silently share every session across all chapters.
    const session = hostOnlyCookie({ path: "/", maxAgeSeconds: 2_592_000 });

    expect(session).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 2_592_000,
    });
    expect(session).not.toHaveProperty("domain");
  });

  it("scopes the two crossing cookies to the root domain", () => {
    const hint = crossSubdomainCookie({
      host: "chapters.sortitionusa.org",
      rootDomain: "sortitionusa.org",
      path: "/",
    });

    expect(hint.domain).toBe("sortitionusa.org");
    expect(hint.httpOnly).toBe(true);
    expect(hint.secure).toBe(true);
    expect(hint.sameSite).toBe("lax");
  });

  it("keeps the handoff nonce off every request but the one that reads it", () => {
    const nonce = crossSubdomainCookie({
      host: "chapters.sortitionusa.org",
      rootDomain: "sortitionusa.org",
      path: "/api/auth/sso",
    });

    expect(nonce.path).toBe("/api/auth/sso");
    expect(nonce.domain).toBe("sortitionusa.org");
  });

  it("drops the Domain when the host isn't under the root domain", () => {
    // A `Domain` the browser doesn't consider a parent of the current host
    // gets the entire cookie rejected — which on a preview or a single-host
    // dev server would break the flow that depends on it, silently.
    for (const host of ["127.0.0.1:8787", "local-chapter-sites.workers.dev", "localhost"]) {
      const cookie = crossSubdomainCookie({
        host,
        rootDomain: "sortitionusa.org",
        path: "/",
      });
      expect(cookie, host).not.toHaveProperty("domain");
    }
  });

  it("matches a subdomain of the root domain, and nothing that merely ends with it", () => {
    const attacker = crossSubdomainCookie({
      host: "notsortitionusa.org",
      rootDomain: "sortitionusa.org",
      path: "/",
    });
    expect(attacker).not.toHaveProperty("domain");

    const real = crossSubdomainCookie({
      host: "dc.sortitionusa.org:443",
      rootDomain: "sortitionusa.org",
      path: "/",
    });
    expect(real.domain).toBe("sortitionusa.org");
  });
});
