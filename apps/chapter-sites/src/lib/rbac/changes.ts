import type { Capability } from "./capabilities";

/**
 * The capabilities a request needs, worked out from what it actually changes.
 *
 * A form that submits every field on a page asks for permission over every
 * field on that page if the check is written against the form. That is how
 * `chapter.content.edit` came to govern the chapter's visibility: the Design
 * form saves eight things at once, so the coarsest of them decided all eight.
 * Splitting the capability list fixed the naming; this fixes the checking.
 * Each field names the capability that changing *it* needs, and the capability
 * is required only when the submission actually changes that field — so an
 * account that may write the description doesn't need permission over the
 * visibility toggle it left exactly as it found it.
 *
 * The property that makes this safe is that one record answers both
 * questions. A field the diff calls unchanged is not written, so a comparison
 * that errs in the permissive direction skips the write it skipped the check
 * for, rather than writing something nobody was authorized for. Keep it that
 * way: never write a field that isn't in this set, and never widen a
 * comparison without asking what it would then let through.
 *
 * Building one of these is not the check. `defineChapterUpdateAction` is —
 * it takes the set as a required argument, runs the capabilities before the
 * handler exists, and passes the update in, so there is no order of writing
 * an action in which the fields arrive unchecked.
 */
export interface ChangeSet<TUpdate> {
  /**
   * A field of the update, its capability, and the two values to compare.
   * Values equal under `equals` (`Object.is` by default) are not a change:
   * nothing is required and nothing is written.
   */
  field<K extends keyof TUpdate>(
    key: K,
    capability: Capability,
    current: TUpdate[K],
    next: TUpdate[K],
    equals?: (a: TUpdate[K], b: TUpdate[K]) => boolean,
  ): void;

  /**
   * Something the request does that isn't a field on the update — replacing
   * the group photo, which is a write to R2 whose key is only known after it
   * succeeds. The capability is required when `happening` is true, and the
   * handler performs the effect *after* the check, never before: an
   * unauthorized caller must not be able to make us spend a bucket write.
   */
  effect(capability: Capability, happening: boolean): void;

  /**
   * What has accumulated: the capabilities to check, and the update to write
   * once they pass.
   *
   * For `defineChapterUpdateAction`, which checks every capability here and
   * then hands the update to the handler as an argument. Opening the set in
   * an action is helping yourself to the values without the check that clears
   * them, and ESLint says so (`no-restricted-properties`).
   */
  pending(): { capabilities: Capability[]; update: Partial<TUpdate> };
}

export function changeSet<TUpdate>(): ChangeSet<TUpdate> {
  // A Set, because several fields share a capability — three of the Design
  // form's are `chapter.content.edit` — and the same check twice says nothing.
  const capabilities = new Set<Capability>();
  const update: Partial<TUpdate> = {};

  return {
    field(key, capability, current, next, equals = Object.is) {
      if (equals(current, next)) return;
      capabilities.add(capability);
      update[key] = next;
    },
    effect(capability, happening) {
      if (happening) capabilities.add(capability);
    },
    pending() {
      return { capabilities: [...capabilities], update };
    },
  };
}
