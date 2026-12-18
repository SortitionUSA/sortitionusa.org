/**
 * The tooltip any element with `data-tooltip` shows: on hover, and on keyboard
 * focus for one that takes focus. It is the sighted reader's copy of words the
 * element already gives assistive technology — an icon link's aria-label, a
 * count's visually hidden text — so the tooltip itself is aria-hidden: pointed
 * at with aria-describedby, a reader would hear the label twice.
 *
 * One tooltip serves the whole page, a `popover` so it draws in the top layer,
 * above a modal dialog and outside any `overflow` that would clip it. Floating
 * UI places it: above the element, flipping below and sliding along to stay in
 * the window. The library is fetched the first time a tooltip is about to open,
 * so a page nobody hovers over never loads it.
 *
 * It stays open while the pointer crosses onto it and closes on Escape, so it
 * can be read and dismissed without moving away (WCAG 1.4.13). A touch never
 * opens it: there is no hover to end it, and a tap means the element's action.
 */

import type { ComputePositionConfig } from "@floating-ui/dom";

/** As long as a browser's own title tooltip waits, near enough, so passing over a row of icons doesn't flash each one. */
const SHOW_DELAY_MS = 400;
/** Long enough for the pointer to cross the gap from the element onto the tooltip. */
const HIDE_DELAY_MS = 100;

const loadFloatingUi = () => import("@floating-ui/dom");

let tooltip: HTMLElement;
/** Whether the last thing the reader did was press a key, so a focus is theirs rather than a click's or an autofocus's. */
let keyboard = false;
let anchor: HTMLElement | null = null;
let stopUpdating: (() => void) | undefined;
let timer: number | undefined;

function later(action: () => void, ms: number) {
  window.clearTimeout(timer);
  timer = window.setTimeout(action, ms);
}

async function show(target: HTMLElement) {
  window.clearTimeout(timer);
  if (target === anchor) return;
  hide();
  anchor = target;

  let library;
  try {
    library = await loadFloatingUi();
  } catch {
    if (anchor === target) anchor = null;
    return;
  }
  const { autoUpdate, computePosition, flip, offset, shift } = library;
  // Moved away, or onto another, while the library loaded.
  if (anchor !== target) return;

  // A modal dialog makes everything outside it inert, a tooltip in <body> included.
  const host = target.closest("dialog[open]") ?? document.body;
  if (tooltip.parentElement !== host) host.append(tooltip);
  tooltip.textContent = target.dataset.tooltip ?? "";
  tooltip.showPopover();
  // As far from its element and the window's edge as its text is from its border. Read per show,
  // as the skin tester can change the skin under an open page.
  const space = parseFloat(getComputedStyle(tooltip).paddingInlineStart);
  const options = {
    strategy: "fixed",
    placement: "top",
    middleware: [offset(space), flip({ padding: space }), shift({ padding: space })],
  } satisfies ComputePositionConfig;

  stopUpdating = autoUpdate(target, tooltip, async () => {
    // Taken out of the page under the pointer or the focus, it sends neither pointerout nor focusout.
    if (!target.isConnected) return hide();
    const { x, y } = await computePosition(target, tooltip, options);
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  });
}

function hide() {
  window.clearTimeout(timer);
  stopUpdating?.();
  stopUpdating = undefined;
  anchor = null;
  tooltip.hidePopover();
}

const triggerOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-tooltip]") : null;

const onTooltip = (target: EventTarget | null) => target instanceof Node && tooltip.contains(target);

export function mountTooltips(): void {
  tooltip = document.createElement("div");
  tooltip.className = "tooltip";
  tooltip.popover = "manual";
  tooltip.setAttribute("aria-hidden", "true");
  document.body.append(tooltip);

  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    const trigger = triggerOf(event.target);
    if (trigger) {
      // From one element straight to the next, the tooltip is already up: no need to wait again.
      if (anchor) void show(trigger);
      else {
        // Fetched while the delay runs, so the first tooltip isn't late by a round trip.
        loadFloatingUi().catch(() => undefined);
        later(() => void show(trigger), SHOW_DELAY_MS);
      }
    } else if (onTooltip(event.target)) {
      window.clearTimeout(timer);
    }
  });

  document.addEventListener("pointerout", (event) => {
    if (event.pointerType === "touch") return;
    const leaving = triggerOf(event.target) ?? (onTooltip(event.target) ? anchor : null);
    if (!leaving) return;
    const into = event.relatedTarget;
    if (into instanceof Node && (leaving.contains(into) || onTooltip(into))) return;
    if (anchor) later(hide, HIDE_DELAY_MS);
    else window.clearTimeout(timer);
  });

  // Keyboard focus only: a click focuses a button too, and wants its action, not a label. Not
  // :focus-visible, which a dialog's autofocused close button matches with no key pressed.
  document.addEventListener("focusin", (event) => {
    const trigger = triggerOf(event.target);
    if (trigger && keyboard) void show(trigger);
  });
  document.addEventListener("focusout", (event) => {
    if (anchor && triggerOf(event.target) === anchor) hide();
  });

  document.addEventListener("pointerdown", () => {
    keyboard = false;
    hide();
  });
  document.addEventListener("keydown", (event) => {
    keyboard = true;
    if (event.key === "Escape") hide();
  });
}
