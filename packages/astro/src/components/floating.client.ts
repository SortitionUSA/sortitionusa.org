import type { ComputePositionConfig } from "@floating-ui/dom";

/**
 * Floating UI, which places what opens over the page: the tooltip, a
 * dropdown's panel. Fetched only when one is about to open, so a page nobody
 * opens anything on never loads it; a failed fetch resolves to null, and the
 * element stays where the stylesheet puts it.
 */
export const loadFloatingUi = () => import("@floating-ui/dom").catch(() => null);

export type FloatingUi = NonNullable<Awaited<ReturnType<typeof loadFloatingUi>>>;

/**
 * Keeps `floating` placed against `reference` as the page scrolls, resizes or
 * reflows, until the returned function is called. A reference taken out of the
 * page calls `detached`, as it sends neither pointerout nor focusout to say so.
 */
export function follow(
  ui: FloatingUi,
  reference: HTMLElement,
  floating: HTMLElement,
  options: ComputePositionConfig,
  detached?: () => void,
): () => void {
  return ui.autoUpdate(reference, floating, async () => {
    if (!reference.isConnected) return detached?.();
    const { x, y } = await ui.computePosition(reference, floating, options);
    floating.style.left = `${x}px`;
    floating.style.top = `${y}px`;
  });
}
