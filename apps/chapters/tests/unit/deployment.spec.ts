import { readFileSync } from "node:fs";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";
import { SANDBOX_BARS } from "@sortitionusa/astro/layouts/sandboxBar";

/**
 * `DEPLOYMENT` is what keeps a non-production calendar from passing for the
 * real one, and it is only ever missing by omission: wrangler's `vars` don't
 * inherit, so a new environment that copies another's block and forgets the
 * line gets `undefined`, and the name it publishes loses its label. Checked
 * here rather than trusted, the same way the dev-only flag is.
 */
interface WranglerConfig {
  vars: Record<string, string>;
  env: Record<string, { vars: Record<string, string> }>;
}

const config = parse(
  readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8"),
) as WranglerConfig;

describe("every environment says which deployment it is", () => {
  const environments: Array<[string, Record<string, string>]> = [
    ["local (top level)", config.vars],
    ...Object.entries(config.env).map(([name, env]): [string, Record<string, string>] => [name, env.vars]),
  ];

  for (const [name, vars] of environments) {
    it(`declares DEPLOYMENT in ${name}`, () => {
      expect(vars.DEPLOYMENT, name).toMatch(/^[a-z]+$/);
    });

    // Every link to the main website is built from it, so one left out by the
    // same omission is every such link reading "undefined/chapters". An origin
    // and nothing more: the links add their own paths.
    it(`says where the website is in ${name}`, () => {
      expect(vars.WEBSITE_ORIGIN, name).toMatch(/^https?:\/\/[a-z0-9.:_-]+$/i);
    });
  }

  // The sandbox bar's color and name are its own (packages/astro's layouts/sandboxBar.ts); one the
  // bar doesn't know would show as production's.
  it("gives each a sandbox bar of its own", () => {
    const deployments = [...new Set(environments.map(([, vars]) => vars.DEPLOYMENT!))];
    for (const deployment of deployments) expect(Object.keys(SANDBOX_BARS)).toContain(deployment);
    const backgrounds = deployments.map((deployment) => SANDBOX_BARS[deployment]!.background);
    expect(new Set(backgrounds).size).toBe(deployments.length);
  });

  it("calls exactly one of them production", () => {
    const production = environments
      .filter(([, vars]) => vars.DEPLOYMENT === "production")
      .map(([name]) => name);
    expect(production).toEqual(["production"]);
  });
});
