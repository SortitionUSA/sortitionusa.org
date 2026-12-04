/**
 * Delivering a request after the response, in `waitUntil`, retrying one that
 * fails to arrive — back-channel logouts and new Squarespace contacts.
 *
 * Three tries, each cut off after ATTEMPT_TIMEOUT_MS, take 20 seconds at
 * most, well inside the 30 a Worker keeps running after its response. A
 * receiver asleep or starting may fail the first. Most 4xx answers are the
 * receiver refusing the request, which asking again won't change, so only
 * RETRYABLE_REFUSALS are asked again.
 */

const RETRY_DELAYS_MS = [1_000, 4_000];
const ATTEMPT_TIMEOUT_MS = 5_000;

/** Refusals worth asking again after: the request timing out, or too many at once. */
const RETRYABLE_REFUSALS = new Set([408, 429]);

export interface DeliveryDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
}

export const realDeliveryDeps: DeliveryDeps = {
  fetch: (input, init) => fetch(input, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * How a delivery ended: the answer it was given, unread, or, given up on, its
 * last status or the error that stopped it arriving.
 */
export type Delivery =
  { ok: true; response: Response } | { ok: false; status: number | null; error?: string };

/**
 * Sends `init` to `url` until it is answered `ok`, or with a status
 * `accepted` takes as done, or retrying is over. A caller that doesn't read
 * the answer cancels its body: Workers counts an unread one against its
 * open connections. Never throws.
 */
export async function deliverWithRetries(
  url: string,
  init: RequestInit,
  deps: DeliveryDeps,
  accepted: (status: number) => boolean = () => false,
): Promise<Delivery> {
  for (let attempt = 0; ; attempt++) {
    let status: number | null = null;
    let error: string | undefined;
    try {
      const response = await deps.fetch(url, { ...init, signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS) });
      status = response.status;
      if (response.ok || accepted(status)) return { ok: true, response };
      await response.body?.cancel();
    } catch (thrown) {
      // Unreachable or timed out: worth another attempt.
      error = thrown instanceof Error ? thrown.message : String(thrown);
    }
    const delay = RETRY_DELAYS_MS[attempt];
    const final = status !== null && status < 500 && !RETRYABLE_REFUSALS.has(status);
    if (final || delay === undefined) return { ok: false, status, error };
    await deps.sleep(delay);
  }
}
