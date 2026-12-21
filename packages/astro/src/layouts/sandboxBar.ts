/**
 * How the sandbox bar (./SandboxBar.astro) tells one environment from another, by its
 * `DEPLOYMENT` (each app's wrangler.jsonc): a background of its own, so a glance says which one
 * this is, and, in all but production, its name. Literal colors, not tokens, as the bar's other
 * values are.
 */
export const SANDBOX_BARS: Record<string, { background: string; name?: string }> = {
  local: { background: "#b8f0b0", name: "local" },
  preview: { background: "#ffc4e6", name: "preview" },
  staging: { background: "#a8dcff", name: "staging" },
  production: { background: "#ffef5c" },
};

/** The bar for a deployment; one the map doesn't know shows as production's. */
export const sandboxBar = (deployment: string | undefined) =>
  SANDBOX_BARS[deployment ?? ""] ?? SANDBOX_BARS.production!;
