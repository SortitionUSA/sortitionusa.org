/**
 * The tooltip any element with `data-tooltip` shows: on hover, and on keyboard
 * focus for one that takes focus. It is the sighted reader's copy of words the
 * element already gives assistive technology — an icon link's aria-label, a
 * count's visually hidden text — so the tooltip itself is aria-hidden: pointed
 * at with aria-describedby, a reader would hear the label twice.
 *
 * One tooltip serves the whole page, a `popover` so it draws in the top layer,
 * above a modal dialog and outside any `overflow` that would clip it. Floating
 * UI places it: above the element, or on the side its `data-tooltip-placement`
 * names, flipping to the opposite side and sliding along to stay in the window, fetched when a tooltip is about to open (./floating.client.ts).
 *
 * It stays open while the pointer crosses onto it and closes on Escape, so it
 * can be read and dismissed without moving away (WCAG 1.4.13). A touch has no
 * hover, so a tap opens it, and the next tap anywhere closes it; but not on a
 * link or a control, where a tap means the element's action.
 */

import type { ComputePositionConfig } from "@floating-ui/dom";
import { follow, loadFloatingUi } from "./floating.client";

const PLACEMENTS = ["top", "right", "bottom", "left"] as const;
type Placement = (typeof PLACEMENTS)[number];
const placementOf = (target: HTMLElement): Placement =>
  PLACEMENTS.find((side) => side === target.dataset.tooltipPlacement) ?? "top";

/** As long as a browser's own title tooltip waits, near enough, so passing over a row of icons doesn't flash each one. */
const SHOW_DELAY_MS = 400;
/** Long enough for the pointer to cross the gap from the element onto the tooltip. */
const HIDE_DELAY_MS = 100;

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

  const ui = await loadFloatingUi();
  // Moved away, or onto another, while the library loaded.
  if (anchor !== target) return;
  if (!ui) {
    anchor = null;
    return;
  }
  const { flip, offset, shift } = ui;

  // A modal dialog makes everything outside it inert, a tooltip in <body> included.
  const host = target.closest("dialog[open]") ?? document.body;
  if (tooltip.parentElement !== host) host.append(tooltip);
  tooltip.textContent = target.dataset.tooltip ?? "";
  tooltip.showPopover();
  // As far from its element and the window's edge as its text is from its border. Read per show,
  // as the skin chooser can change the skin under an open page.
  const space = parseFloat(getComputedStyle(tooltip).paddingInlineStart);
  const options = {
    strategy: "fixed",
    placement: placementOf(target),
    middleware: [offset(space), flip({ padding: space }), shift({ padding: space })],
  } satisfies ComputePositionConfig;

  stopUpdating = follow(ui, target, tooltip, options, hide);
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

/** What a tap already does something to, itself or by being inside it. */
const ACTIONABLE = "a, button, summary, label, input, select, textarea";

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
        void loadFloatingUi();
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

  /** What the tooltip was open on when the pointer went down, so tapping that again only closes it. */
  let closed: HTMLElement | null = null;
  document.addEventListener("pointerdown", () => {
    keyboard = false;
    closed = anchor;
    hide();
  });
  // A touch that scrolls the page ends in a pointercancel instead.
  document.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "touch") return;
    const trigger = triggerOf(event.target);
    if (trigger && trigger !== closed && !trigger.closest(ACTIONABLE)) void show(trigger);
  });
  document.addEventListener("keydown", (event) => {
    keyboard = true;
    if (event.key === "Escape") hide();
  });
}
