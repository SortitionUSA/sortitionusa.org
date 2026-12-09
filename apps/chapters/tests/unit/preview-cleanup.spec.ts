import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";
import { PREVIEW_WORKERS, previewAlias } from "../../../../packages/astro/preview/alias.mjs";
import {
  aliasOf,
  versionsToDelete,
  type PreviewVersion,
} from "../../../../packages/astro/preview/cleanup.mjs";

const REPO = fileURLToPath(new URL("../../../../", import.meta.url));
const LONGEST = PREVIEW_WORKERS.reduce((a, b) => (b.length > a.length ? b : a));

describe("the alias a branch gets", () => {
  it("passes an ordinary branch name through", () => {
    expect(previewAlias("preview-host-prefix")).toBe("preview-host-prefix");
  });

  it("makes a hostname out of one that isn't", () => {
    expect(previewAlias("feat/Add_Thing")).toBe("feat-add-thing");
  });

  /*
   * The router splits the branch from the tenant on the first `--`, and a
   * chapter slug may contain one (`new--york`), so an alias that doubled a
   * hyphen would be read as a branch ending early and a tenant beginning with
   * the rest of its own name.
   */
  it("never doubles a hyphen", () => {
    expect(previewAlias("a--b")).toBe("a-b");
    expect(previewAlias("release/v2--rc1")).toBe("release-v2-rc1");
  });

  // The alias and a Worker's name share one 63-character DNS label, and one
  // alias reaches every preview Worker the router serves.
  it("leaves room for the longest Worker name", () => {
    expect(`${previewAlias("x".repeat(80))}-${LONGEST}`.length).toBe(63);
  });

  // The budget is only as good as the list it is taken from.
  it("is budgeted for the Workers each project's preview uploads", () => {
    const previewName = (project: string) =>
      (
        parse(readFileSync(`${REPO}/apps/${project}/wrangler.jsonc`, "utf8")) as {
          env: { preview: { name: string } };
        }
      ).env.preview.name;
    expect([...PREVIEW_WORKERS].sort()).toEqual(["chapters", "website"].map(previewName).sort());
  });

  it("does not end on the hyphen a truncation landed on", () => {
    // Cut where the label runs out, which is the hyphen standing in for "/".
    const fill = 63 - LONGEST.length - 2;
    expect(fill).toBe(45);
    expect(previewAlias(`${"x".repeat(fill)}/thing`)).toBe("x".repeat(fill));
    expect(previewAlias("-lead-and-trail-")).toBe("lead-and-trail");
  });

  // The workflow turns this into an error rather than uploading an unnamed
  // preview; the empty string is how it finds out.
  it("gives nothing back for a branch that is all punctuation", () => {
    expect(previewAlias("///")).toBe("");
  });
});

describe("which versions a cleanup deletes", () => {
  const preview = (id: string, alias: string): PreviewVersion => ({
    id,
    number: Number(id.slice(1)),
    annotations: { "workers/alias": alias, "workers/message": "an upload" },
  });
  /** The ordinary deploy history: the bootstrap's version, and anything since. */
  const deployed = (id: string): PreviewVersion => ({
    id,
    number: Number(id.slice(1)),
    annotations: { "workers/message": "a deploy" },
  });

  const versions = [
    preview("v1", "pr-one"),
    preview("v2", "pr-two"),
    deployed("v3"),
    { id: "v4", number: 4 },
  ];

  it("recognizes a preview by the alias it wears", () => {
    expect(aliasOf(preview("v1", "pr-one"))).toBe("pr-one");
    expect(aliasOf(deployed("v3"))).toBeNull();
    expect(aliasOf({ id: "v4", number: 4 })).toBeNull();
  });

  it("takes only the named branch when tearing one down", () => {
    const doomed = versionsToDelete(versions, { alias: "pr-one", keep: [] });
    expect(doomed.map((v) => v.id)).toEqual(["v1"]);
  });

  it("takes nothing when the named branch has no preview left", () => {
    expect(versionsToDelete(versions, { alias: "pr-gone", keep: [] })).toEqual([]);
  });

  it("takes every preview no open pull request still wants", () => {
    const doomed = versionsToDelete(versions, { keep: ["pr-two"] });
    expect(doomed.map((v) => v.id)).toEqual(["v1"]);
  });

  /*
   * The whole risk of the sweep in one test. An unaliased version is the
   * Worker's ordinary deploy history — including whatever is currently live —
   * and a rule that read "not in the keep list" without first asking "is this
   * a preview at all" would delete the environment rather than clean it.
   */
  it("never takes a version that is not a preview, even with nothing to keep", () => {
    const doomed = versionsToDelete(versions, { keep: [] });
    expect(doomed.map((v) => v.id)).toEqual(["v1", "v2"]);
  });

  /*
   * The API refuses to delete a Worker's newest version, and the first refusal
   * would abort every deletion queued behind it. The newest is found by number,
   * not by position, because the listing's order is the API's to choose.
   */
  it("leaves the newest version, even a preview nobody wants", () => {
    const newestFirst = [preview("v6", "pr-six"), preview("v5", "pr-five"), ...versions];
    expect(versionsToDelete(newestFirst, { alias: "pr-six", keep: [] })).toEqual([]);
    expect(versionsToDelete(newestFirst, { keep: [] }).map((v) => v.id)).toEqual(["v5", "v1", "v2"]);
  });
});
