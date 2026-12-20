import { ActionError, type ActionAPIContext } from "astro:actions";
import { z } from "astro:schema";
import {
  inviteLater,
  tellSelectedLater,
  type SelectionNoticeScope,
} from "@sortitionusa/accounts/accounts/selectionNotice";
import { getChapterById } from "@sortitionusa/accounts/db/chapters";
import {
  cancelSelection,
  createSelection,
  deleteDraft,
  drawSelection,
  featureKeysOf,
  freezePool,
  publishSelection,
  removeSelected,
  respondToSelection,
  setShares,
  sharesOf,
  updateDraft,
} from "@sortitionusa/accounts/db/selections";
import { REMOVAL_REASONS, sharesProblem } from "@sortitionusa/accounts/selections/eligibility";
import { MAX_TITLE_LENGTH, maySelections, readDraft, readShares, selectionPath } from "../lib/selections";
import { db, defineSelectionAction, defineUserAction, noticeScope } from "./_shared";

// What a selection's pages do (src/pages/members/selections): a member's answer, and an admin
// taking it from a draft to its draw. Each is asked of the selection's own row.

const named = z.object({ selectionId: z.string() });

/** A form read whole, since a draft's has a field for every cell, with which selection it is for. */
const wholeForm = z
  .instanceof(FormData)
  .transform((form) => ({ form, selectionId: String(form.get("selectionId") ?? "") }));

function refuse(problem: string | null | undefined): void {
  if (problem) throw new ActionError({ code: "BAD_REQUEST", message: problem });
}

const selectionScope = (context: ActionAPIContext, selectionId: string): SelectionNoticeScope => ({
  ...noticeScope(context),
  selectionUrl: new URL(selectionPath(selectionId), context.url).href,
});

export const create = defineUserAction({
  input: z.object({
    title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
    chapterId: z
      .string()
      .nullish()
      .transform((id) => id || null),
  }),
  handler: async (input, context, user) => {
    if (!maySelections(context.locals.roles, input.chapterId, "draft")) {
      throw new ActionError({ code: "FORBIDDEN", message: "You don't have permission to do that." });
    }
    // A global admin holds the capability over any id at all, so it has to be a chapter's.
    if (input.chapterId && (await getChapterById(db(context), input.chapterId))?.status !== "active") {
      throw new ActionError({ code: "BAD_REQUEST", message: "Choose a chapter." });
    }
    return { id: await createSelection(db(context), { ...input, createdBy: user.id }) };
  },
});

/** Saves a draft, and publishes it if that was the button pressed. */
export const saveDraft = defineSelectionAction("draft", {
  input: wholeForm,
  handler: async ({ form }, context, selection) => {
    const publishing = form.has("publish");
    if (publishing && !maySelections(context.locals.roles, selection.chapter_id, "conduct")) {
      throw new ActionError({ code: "FORBIDDEN", message: "You don't have permission to do that." });
    }
    const { draft, problems } = readDraft(form);
    refuse(problems.join(" "));
    // Saved before it can be refused, so percentages that don't add up yet aren't lost.
    await updateDraft(db(context), selection.id, draft);
    if (publishing) {
      const shares = sharesOf(draft);
      refuse(shares && sharesProblem(shares.values()));
      await publishSelection(db(context), selection.id);
    }
    return { done: publishing ? ("published" as const) : ("saved" as const) };
  },
});

export const removeDraft = defineSelectionAction("draft", {
  input: named,
  handler: async (_input, context, selection) => {
    await deleteDraft(db(context), selection.id);
    return { done: "deleted" as const };
  },
});

/** A member's own answer, which only someone the selection is for gives. */
export const respond = defineSelectionAction("view", {
  input: named.extend({ takingPart: z.enum(["yes", "no"]) }),
  handler: async (input, context, selection, user) => {
    await respondToSelection(db(context), selection.id, user.id, input.takingPart === "yes");
    return { done: "answered" as const };
  },
});

export const invite = defineSelectionAction("conduct", {
  input: named,
  handler: async (_input, context, selection) => {
    if (selection.status !== "published") refuse("Invitations are sent while the selection is open.");
    inviteLater(selectionScope(context, selection.id), selection);
    return { done: "inviting" as const };
  },
});

export const saveShares = defineSelectionAction("conduct", {
  input: wholeForm,
  handler: async ({ form }, context, selection) => {
    const shares = readShares(form, featureKeysOf(selection));
    refuse(sharesProblem(sharesOf({ shares })!.values()));
    await setShares(db(context), selection.id, shares);
    return { done: "saved" as const };
  },
});

export const freeze = defineSelectionAction("conduct", {
  input: named,
  handler: async (_input, context, selection) => {
    await freezePool(db(context), selection);
    return { done: "frozen" as const };
  },
});

export const draw = defineSelectionAction("conduct", {
  input: named,
  handler: async (_input, context, selection) => {
    const selected = await drawSelection(db(context), selection);
    tellSelectedLater(selectionScope(context, selection.id), selection, selected);
    return { done: "drawn" as const };
  },
});

/** The most people removed at once: each takes statements of its own to replace. */
const MAX_REMOVED_AT_ONCE = 100;

export const remove = defineSelectionAction("conduct", {
  input: named.extend({
    people: z.array(z.string()).min(1, "Choose who to remove.").max(MAX_REMOVED_AT_ONCE),
    reason: z.enum(REMOVAL_REASONS),
  }),
  handler: async (input, context, selection, user) => {
    const promoted = await removeSelected(db(context), selection.id, {
      poolIds: [...new Set(input.people)],
      reason: input.reason,
      removedBy: user.id,
    });
    tellSelectedLater(selectionScope(context, selection.id), selection, promoted);
    return { done: "removed" as const };
  },
});

export const cancel = defineSelectionAction("conduct", {
  input: named.extend({ reason: z.string().trim().min(1, "Give a reason.").max(500) }),
  handler: async (input, context, selection) => {
    await cancelSelection(db(context), selection.id, input.reason);
    return { done: "cancelled" as const };
  },
});
