import { EMBED_HEIGHT, EMBED_LEAVING, EMBED_READY, memberEmailFrom } from "./parentMessages";

/**
 * Talks to the page framing the chapters embed — see ./parentMessages.ts.
 *
 * Every message goes out addressed to each allowed origin in turn rather than
 * to `*`: postMessage delivers only where the target origin matches the
 * window's, so the ones that don't are dropped by the browser, and a page
 * framing us from anywhere else hears nothing.
 */
export function mountParentBridge(): void {
  if (window.parent === window) return;

  const root = document.querySelector<HTMLElement>("[data-embed-parent-origins]");
  const origins = (root?.dataset.embedParentOrigins ?? "").split(" ").filter(Boolean);
  if (origins.length === 0) return;

  const tell = (message: object) => {
    for (const origin of origins) window.parent.postMessage(message, origin);
  };

  window.addEventListener("message", (event) => {
    const email = memberEmailFrom(event, origins, window.parent);
    if (email === null) return;
    // Never over what the visitor has typed: the parent's answer can arrive
    // after they've started, and the address is theirs to correct.
    for (const input of document.querySelectorAll<HTMLInputElement>("[data-embed-email]")) {
      if (input.value === "") input.value = email;
    }
  });

  // The parent can't size an iframe to its content on its own, so the frame
  // reports its height whenever it changes.
  new ResizeObserver(() => {
    tell({ type: EMBED_HEIGHT, height: document.documentElement.scrollHeight });
  }).observe(document.body);

  // Whatever loads next has to say ready for itself, or stay unseen.
  window.addEventListener("pagehide", () => tell({ type: EMBED_LEAVING }));

  tell({ type: EMBED_READY });
}
