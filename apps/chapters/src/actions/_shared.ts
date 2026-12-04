import { env } from "cloudflare:workers";
import { ActionError, defineAction, type ActionAPIContext } from "astro:actions";
// The same import Astro types its own ActionHandler against (see
// astro/dist/actions/runtime/types.d.ts). astro:schema exports `z` as a value
// rather than a namespace, so it offers no types to write these signatures in.
import type * as z from "zod/v4/core";
import { can } from "../lib/rbac/authorize";
import { Refusal } from "../lib/refusal";
import type { LogoutScope } from "../lib/oidc/backchannelLogout";
import { oidcIssuer } from "../lib/oidc/provider";
import type { CapabilityRequirement } from "../lib/rbac/capabilities";
import type { ChangeSet } from "../lib/rbac/changes";
import type { ChapterRow } from "../lib/db/types";

export function requireUser(context: ActionAPIContext) {
  if (!context.locals.user) {
    throw new ActionError({ code: "UNAUTHORIZED", message: "You must be logged in." });
  }
  return context.locals.user;
}

/**
 * `requirement` is every capability the request needs, not any one of them —
 * see `can` in lib/rbac/authorize.ts. A handler that does several separable
 * things names all of them here rather than the widest one.
 */
export function requireChapterCapability(
  context: ActionAPIContext,
  requirement: CapabilityRequirement,
): ChapterRow {
  requireUser(context);
  const tenant = context.locals.tenant;
  if (tenant.kind !== "chapter") {
    throw new ActionError({
      code: "BAD_REQUEST",
      message: "This action is only available on a chapter site.",
    });
  }
  if (!can(context.locals.roles, requirement, { chapterId: tenant.chapter.id })) {
    throw new ActionError({ code: "FORBIDDEN", message: "You don't have permission to do that." });
  }
  return tenant.chapter;
}

export function requireGlobalCapability(context: ActionAPIContext, requirement: CapabilityRequirement): void {
  requireUser(context);
  // A global admin passes this because their grant carries the capability,
  // not because of who they are — don't add an identity check alongside it.
  // These actions exist for that one caller, so an exception for them is an
  // exception for everything, and the capability list stops governing the
  // host it was written for.
  if (!can(context.locals.roles, requirement)) {
    throw new ActionError({ code: "FORBIDDEN", message: "Global admin access required." });
  }
}

/** A handler's Refusal (src/lib/refusal.ts), answered as the action error it is. */
async function answeringRefusals<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Refusal) throw new ActionError({ code: "FORBIDDEN", message: error.message });
    throw error;
  }
}

/** What ending someone's wiki sessions after this response needs (lib/oidc/backchannelLogout.ts). */
export function logoutScope(context: ActionAPIContext): LogoutScope {
  return {
    env,
    issuer: oidcIssuer(context.url, env),
    waitUntil: (promise) => context.locals.cfContext.waitUntil(promise),
  };
}

export function db(_context: ActionAPIContext): D1Database {
  return env.DB;
}

export function bucket(_context: ActionAPIContext): R2Bucket {
  return env.CHAPTER_MEDIA;
}

/** The people-media bucket, where account photos live (lib/accounts/photos.ts). */
export function peopleMedia(_context: ActionAPIContext): R2Bucket {
  return env.PEOPLE_MEDIA;
}

/**
 * The only sanctioned way to define a chapter-scoped action.
 *
 * Taking the requirement as a required argument is the point: a handler cannot
 * be written that forgets the check, because there is no overload without one.
 * The requirement is one capability or a list of them, and a list means all of
 * them: an action that writes several separable things names each one, so the
 * check keeps pace when those things are given to different roles.
 *
 * The authorized chapter is threaded in as a third argument rather than looked
 * up again, so handlers can't drift onto a chapter the caller didn't prove
 * rights to.
 *
 * `accept: "form"` is fixed here too. Every one of these is driven by a plain
 * <form method="POST">, and defineAction's default builds a JSON-only handler
 * that rejects FormData outright — a mistake that shows up only at runtime.
 *
 * Note the ordering Astro imposes: input validation runs before the handler,
 * so a malformed body gets BAD_REQUEST even when the caller was never going to
 * pass the capability check. That predates this wrapper and is unchanged by it.
 *
 * The generic is `z.$ZodType<TInput>` and not the more natural
 * `TInput extends z.$ZodType` + `z.infer<TInput>`: Astro's ActionHandler is a
 * conditional type, and TypeScript refuses to reduce a conditional whose check
 * is a bare type parameter, so that spelling leaves the handler unassignable
 * and forces a cast. Inferring the *output* instead keeps the check type
 * concrete, which resolves the conditional and keeps this file cast-free.
 */
export function defineChapterAction<TInput, TOutput>(
  requirement: CapabilityRequirement,
  config: {
    input: z.$ZodType<TInput>;
    handler: (input: TInput, context: ActionAPIContext, chapter: ChapterRow) => Promise<TOutput>;
  },
) {
  return defineAction({
    accept: "form",
    input: config.input,
    handler: (input, context) =>
      answeringRefusals(() => config.handler(input, context, requireChapterCapability(context, requirement))),
  });
}

/**
 * A chapter action whose write is a set of fields, each with its own
 * capability, checked against what the submission actually changes.
 *
 * Why this exists: a form posts every field it renders, so an action that
 * requires the union of their capabilities makes the widest of them the price
 * of touching any of them. Here the capability for a field is required only
 * when the submission changes that field, so someone who may rewrite the
 * description isn't refused for lacking authority over a toggle they left
 * exactly as they found it.
 *
 * It is unskippable for the same reason the capability argument is. `changes`
 * is a required argument, so the fields and their capabilities have to be
 * declared to define the action at all; the wrapper runs the check itself,
 * before the handler body exists; and the authorized update arrives as a
 * handler argument, so there is no ordering in which a handler holds the
 * values to write before the check that cleared them has passed. A handler
 * that builds its own update object out of `input` and writes that has
 * defeated the wrapper exactly as `defineUserAction`'s would by taking a user
 * id from its input — so don't: write the update you were handed.
 *
 * `changes` must stay pure. It runs before authorization is complete, so it
 * is no place for a write, an upload, or a lookup about a real person; those
 * belong in the handler, which only runs once the check has passed.
 *
 * `requirement` is the floor: what it takes to reach the form at all,
 * regardless of what a particular save alters. A submission that alters
 * nothing needs nothing beyond it — and that must be an answer computed from
 * a diff, never an empty capability list handed to a check, which is why
 * nothing here accepts one.
 */
export function defineChapterUpdateAction<TInput, TUpdate, TOutput>(
  requirement: CapabilityRequirement,
  config: {
    input: z.$ZodType<TInput>;
    changes: (input: TInput, chapter: ChapterRow) => ChangeSet<TUpdate>;
    handler: (
      input: TInput,
      context: ActionAPIContext,
      chapter: ChapterRow,
      update: Partial<TUpdate>,
    ) => Promise<TOutput>;
  },
) {
  return defineAction({
    accept: "form",
    input: config.input,
    handler: (input, context) => {
      const chapter = requireChapterCapability(context, requirement);
      const { capabilities, update } = config.changes(input, chapter).pending();
      // Every capability the submission earned itself, before the handler
      // runs. The two questions are answered by one record: a field the diff
      // called unchanged isn't in `update` either, so a comparison that errs
      // in the permissive direction skips the write it skipped the check for.
      for (const capability of capabilities) {
        requireChapterCapability(context, capability);
      }
      return answeringRefusals(() => config.handler(input, context, chapter, update));
    },
  });
}

/**
 * An action that edits only the caller's own account.
 *
 * This is the one wrapper without a capability, and the reason is that there
 * is no capability that would fit: a name belongs to the person whose name it
 * is, on every host, whether or not they hold a role anywhere. Granting the
 * edit through the RBAC table would mean inventing a permission every user
 * has, which says nothing and would then be checkable against the *wrong*
 * subject.
 *
 * What replaces the capability check is the shape of the handler: the
 * authenticated user is threaded in as an argument, exactly as
 * defineChapterAction threads in the authorized chapter, and nothing in the
 * input can name a different one. A handler that ignores the argument and
 * takes a user id from `input` would be writing to an account the caller
 * never proved anything about — so don't add one; look up nothing, and write
 * only to `user.id`.
 *
 * Anonymous callers never reach the handler: requireUser throws first, and
 * the middleware already 404s the whole /_actions/ surface for them.
 */
export function defineUserAction<TInput, TOutput>(config: {
  input: z.$ZodType<TInput>;
  handler: (
    input: TInput,
    context: ActionAPIContext,
    user: NonNullable<ActionAPIContext["locals"]["user"]>,
  ) => Promise<TOutput>;
}) {
  return defineAction({
    accept: "form",
    input: config.input,
    handler: (input, context) =>
      answeringRefusals(() => config.handler(input, context, requireUser(context))),
  });
}

/** The global-host counterpart of defineChapterAction; same reasoning. */
export function defineGlobalAction<TInput, TOutput>(
  requirement: CapabilityRequirement,
  config: {
    input: z.$ZodType<TInput>;
    handler: (input: TInput, context: ActionAPIContext) => Promise<TOutput>;
  },
) {
  return defineAction({
    accept: "form",
    input: config.input,
    handler: (input, context) => {
      requireGlobalCapability(context, requirement);
      return answeringRefusals(() => config.handler(input, context));
    },
  });
}
