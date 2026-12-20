import { env } from "cloudflare:workers";
import { ActionError, defineAction, type ActionAPIContext } from "astro:actions";
// The same import Astro types its own ActionHandler against; see apps/chapters' src/actions/_shared.ts.
import type * as z from "zod/v4/core";
import { can, isNationalMember } from "@sortitionusa/accounts/rbac/authorize";
import { Refusal } from "@sortitionusa/accounts/refusal";
import type { LogoutScope } from "@sortitionusa/accounts/oidc/backchannelLogout";
import type { NoticeScope } from "@sortitionusa/accounts/accounts/chapterNotice";
import type { CapabilityRequirement } from "@sortitionusa/accounts/rbac/capabilities";
import { getSelection } from "@sortitionusa/accounts/db/selections";
import type { SelectionRow } from "@sortitionusa/accounts/db/types";
import { maySee, maySelection, type SelectionCapability } from "../lib/selections";
import { accountsOrigin, accountUrl, chapterOrigin } from "../lib/accounts";

/**
 * The wrappers every action here is built with, as chapters builds its own
 * (apps/chapters' src/actions/_shared.ts, which says why each is shaped as it is): the
 * requirement, or the signed-in user, is a required argument, so an action that skips the check
 * can't be written. Importing defineAction anywhere else in src/actions is an ESLint error.
 */

export function requireUser(context: ActionAPIContext) {
  if (!context.locals.user) {
    throw new ActionError({ code: "UNAUTHORIZED", message: "You must be logged in." });
  }
  return context.locals.user;
}

/**
 * `requirement` is every capability the request needs, not any one of them. A global admin
 * passes because their grant carries the capability, not because of who they are.
 */
function requireGlobalCapability(context: ActionAPIContext, requirement: CapabilityRequirement): void {
  requireUser(context);
  if (!can(context.locals.roles, requirement)) {
    throw new ActionError({ code: "FORBIDDEN", message: "Global admin access required." });
  }
}

/** A handler's Refusal (packages/accounts' refusal.ts), answered as the action error it is. */
async function answeringRefusals<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Refusal) throw new ActionError({ code: "FORBIDDEN", message: error.message });
    throw error;
  }
}

/**
 * What ending someone's wiki sessions after this response needs. The issuer is the accounts
 * host, the wiki's OpenID Connect provider, whichever site the revocation happens on.
 */
export function logoutScope(context: ActionAPIContext): LogoutScope {
  return {
    env,
    issuer: accountsOrigin(),
    waitUntil: (promise) => context.locals.cfContext.waitUntil(promise),
  };
}

/** What emailing admins a notice needs (packages/accounts' chapterNotice.ts and teamNotice.ts). */
export function noticeScope(context: ActionAPIContext): NoticeScope {
  return {
    env,
    waitUntil: (promise) => context.locals.cfContext.waitUntil(promise),
    chapterOrigin,
    accountUrl: accountUrl(),
  };
}

export function db(_context: ActionAPIContext): D1Database {
  return env.DB;
}

/** An action needing a capability no chapter scopes: the global admin's. */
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

/** defineUserAction for a national member alone: what members' pages, such as /members/volunteer, do. */
export function defineMemberAction<TInput, TOutput>(
  config: Parameters<typeof defineUserAction<TInput, TOutput>>[0],
) {
  return defineUserAction<TInput, TOutput>({
    input: config.input,
    handler: (input, context, user) => {
      if (!isNationalMember(context.locals.roles)) {
        throw new ActionError({ code: "FORBIDDEN", message: "Join Sortition USA first." });
      }
      return config.handler(input, context, user);
    },
  });
}

/**
 * An action that edits only the caller's own account: the user arrives as an argument, and
 * nothing in the input can name another. Write only to `user.id`.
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

/**
 * An action on one selection, national or a chapter's. Whose it is comes from its row, never from
 * the form, and the capability is asked of that: one the caller may not see reads as missing.
 */
export function defineSelectionAction<TInput extends { selectionId: string }, TOutput>(
  capability: SelectionCapability,
  config: {
    input: z.$ZodType<TInput>;
    handler: (
      input: TInput,
      context: ActionAPIContext,
      selection: SelectionRow,
      user: NonNullable<ActionAPIContext["locals"]["user"]>,
    ) => Promise<TOutput>;
  },
) {
  return defineUserAction<TInput, TOutput>({
    input: config.input,
    handler: async (input, context, user) => {
      const selection = await getSelection(env.DB, input.selectionId);
      const { roles } = context.locals;
      if (!selection || !maySee(roles, selection)) {
        throw new ActionError({ code: "NOT_FOUND", message: "There's no such selection." });
      }
      if (!maySelection(roles, selection, capability)) {
        throw new ActionError({ code: "FORBIDDEN", message: "You don't have permission to do that." });
      }
      return config.handler(input, context, selection, user);
    },
  });
}
