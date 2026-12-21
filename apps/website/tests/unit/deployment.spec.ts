import { readFileSync } from "node:fs";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";
import { SANDBOX_BARS } from "@sortitionusa/astro/layouts/sandboxBar";

/**
 * The sandbox bar atop every page takes its color and name from the environment's `DEPLOYMENT`
 * (packages/astro's layouts/sandboxBar.ts), so each environment says which one it is, and one
 * the bar doesn't know would pass for production's.
 */
interface WranglerConfig {
  vars: Record<string, string>;
  env: Record<string, { vars: Record<string, string> }>;
}

const config = parse(
  readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8"),
) as WranglerConfig;

const deployments = [
  ...new Set(
    [config.vars, ...Object.values(config.env).map((env) => env.vars)].map((vars) => vars.DEPLOYMENT!),
  ),
];

describe("the sandbox bar", () => {
  it("knows every environment's deployment", () => {
    for (const deployment of deployments) expect(Object.keys(SANDBOX_BARS)).toContain(deployment);
  });

  it("is a color of its own in each", () => {
    const backgrounds = deployments.map((deployment) => SANDBOX_BARS[deployment]!.background);
    expect(new Set(backgrounds).size).toBe(deployments.length);
  });

  it("names staging and previews", () => {
    expect(SANDBOX_BARS.staging!.name).toBe("staging");
    expect(SANDBOX_BARS.preview!.name).toBe("preview");
  });
});
