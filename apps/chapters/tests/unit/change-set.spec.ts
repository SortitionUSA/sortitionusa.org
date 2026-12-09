import { describe, expect, it } from "vitest";
import { changeSet } from "@sortitionusa/accounts/rbac/changes";

interface Update {
  title?: string;
  colour?: string;
  tags?: string[];
}

describe("changeSet", () => {
  it("requires nothing and writes nothing for a value that didn't move", () => {
    const changes = changeSet<Update>();
    changes.field("title", "chapter.content.edit", "Same", "Same");

    expect(changes.pending()).toEqual({ capabilities: [], update: {} });
  });

  it("pairs the capability with the write, so the two can't come apart", () => {
    const changes = changeSet<Update>();
    changes.field("title", "chapter.content.edit", "Before", "After");

    expect(changes.pending()).toEqual({
      capabilities: ["chapter.content.edit"],
      update: { title: "After" },
    });
  });

  it("names a shared capability once", () => {
    // Three fields of the Design form are chapter.content.edit; asking twice
    // says nothing and would make the check's cost grow with the form.
    const changes = changeSet<Update>();
    changes.field("title", "chapter.content.edit", "a", "b");
    changes.field("colour", "chapter.content.edit", "x", "y");

    expect(changes.pending().capabilities).toEqual(["chapter.content.edit"]);
  });

  it("takes a comparison for values Object.is can't judge", () => {
    // Two equal arrays are never the same reference, so the default would
    // call an untouched list edited and demand permission for it.
    const same = (a: string[] | undefined, b: string[] | undefined) =>
      JSON.stringify(a) === JSON.stringify(b);
    const changes = changeSet<Update>();
    changes.field("tags", "chapter.content.edit", ["one"], ["one"], same);

    expect(changes.pending()).toEqual({ capabilities: [], update: {} });
  });

  it("records an effect as a capability with nothing to write", () => {
    const changes = changeSet<Update>();
    changes.effect("chapter.photo.manage", true);
    changes.effect("chapter.theme.edit", false);

    expect(changes.pending()).toEqual({
      capabilities: ["chapter.photo.manage"],
      update: {},
    });
  });
});
