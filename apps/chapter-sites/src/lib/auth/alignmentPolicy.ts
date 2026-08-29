/**
 * The alignment decision itself, kept free of any Workers-runtime import so
 * it can be unit-tested directly — see tests/unit/alignment.spec.ts. The
 * cookies it reasons about live in ./alignment.ts.
 */

/**
 * How stale a chapter's stamp may get before it re-checks even though no auth
 * event has been recorded.
 *
 * This is the backstop for the cases the hint can't describe: a global session
 * that simply expired (no logout, so nothing stamps), one revoked server-side,
 * or a hint cookie the browser evicted. Without it a chapter session — itself
 * sliding-renewed by every visit — could outlive the global session it was
 * derived from indefinitely.
 *
 * Admin pages re-check hourly because that's where a stale session actually
 * grants something; everywhere else daily is enough, and each re-check costs a
 * redirect to the global host and back.
 */
export const ADMIN_ALIGNMENT_MAX_AGE_SECONDS = 60 * 60;
export const DEFAULT_ALIGNMENT_MAX_AGE_SECONDS = 24 * 60 * 60;

export function nowStamp(): number {
  return Math.floor(Date.now() / 1000);
}

export interface AlignmentInputs {
  /** Last auth event on the global host, per this browser's domain cookie. */
  hint: number | null;
  /** This chapter's last alignment attempt. */
  chapterStamp: number | null;
  /** Whether the chapter currently has a session for this browser. */
  hasSession: boolean;
  maxAgeSeconds: number;
  now: number;
}

export function shouldAlign({
  hint,
  chapterStamp,
  hasSession,
  maxAgeSeconds,
  now,
}: AlignmentInputs): boolean {
  // No hint at all. For a signed-out visitor that's the common case — nobody
  // has ever authenticated in this browser — and bouncing them would drag
  // every anonymous reader and crawler through the global host.
  //
  // With a session it means the opposite: sessions here only ever come from an
  // alignment, so a hint existed when this one was created and is now gone —
  // evicted, cleared, or expired. The session has nothing vouching for it, so
  // re-check.
  if (hint === null) return hasSession;

  // Never aligned against this hint at all.
  if (chapterStamp === null) return true;

  // The global host has authenticated (or signed out) since this chapter last
  // looked. This is the case that carries both a login and a logout across.
  if (hint > chapterStamp) return true;

  // Up to date as far as the stamps know — but stamps only move on events, and
  // a global session can lapse without one. Re-check periodically while there
  // is a session to lose; a signed-out chapter has nothing to correct and can
  // wait for a real event.
  if (hasSession && now - chapterStamp > maxAgeSeconds) return true;

  return false;
}
