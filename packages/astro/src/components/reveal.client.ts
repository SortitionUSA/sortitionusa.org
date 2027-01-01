/**
 * Opens and closes the fields a form only sometimes asks about.
 *
 * Each `[data-reveal-when]` names a control and the values that make its field
 * relevant. A closed field is disabled as well as hidden: a form must not post
 * an answer to a question it stopped asking, and the answer left behind in a
 * hidden field is exactly the one nobody looked at. `inert` keeps it off the
 * tab order and out of the accessibility tree for the same reason.
 *
 * Nothing here runs without a script, which is the point — the markup renders
 * every field open.
 */

/** The reveal element, in the DOM terms this file may safely name. */
interface RevealElement {
  dataset: Record<string, string | undefined>;
  classList: { add(token: string): void; toggle(token: string, force: boolean): void };
  toggleAttribute(name: string, force: boolean): void;
  querySelectorAll(selectors: string): Iterable<{ disabled: boolean }>;
}

interface Control {
  value: string;
  type: string;
  checked?: boolean;
  addEventListener(type: "change", listener: () => void): void;
}

/**
 * How long the close takes, read from the stylesheet rather than repeated
 * here: the clip has to come off when the movement stops, and under
 * `prefers-reduced-motion` that is immediately.
 */
function movementMs(reveal: RevealElement): number {
  const duration = getComputedStyle(reveal as unknown as Element).transitionDuration;
  return (parseFloat(duration) || 0) * 1000;
}

export function mountReveals(): void {
  for (const node of document.querySelectorAll("[data-reveal-when]")) {
    const reveal = node as unknown as RevealElement;

    // Astro hoists this module once per page and the component can be rendered
    // many times, so the mount is the component's, not the module's.
    if (reveal.dataset.revealMounted === "1") continue;
    reveal.dataset.revealMounted = "1";

    const control = document.getElementById(reveal.dataset.revealWhen ?? "") as unknown as
      Control | undefined;
    if (!control) continue;

    const opensFor = new Set((reveal.dataset.revealEquals ?? "").split(" "));
    let settle: ReturnType<typeof setTimeout> | undefined;

    const apply = (moving: boolean) => {
      // An unticked checkbox still has its value, and posts none.
      const open = opensFor.has(control.value) && (control.type !== "checkbox" || control.checked === true);
      reveal.classList.toggle("is-closed", !open);
      reveal.toggleAttribute("inert", !open);
      for (const field of reveal.querySelectorAll("input, select, textarea")) {
        field.disabled = !open;
      }

      reveal.classList.toggle("is-moving", moving);
      clearTimeout(settle);
      if (moving) settle = setTimeout(() => reveal.classList.toggle("is-moving", false), movementMs(reveal));
    };

    control.addEventListener("change", () => apply(true));
    apply(false);

    // Only changes animate: the state the form opens in is where its fields
    // belong, not somewhere they moved to.
    requestAnimationFrame(() => reveal.classList.add("is-mounted"));
  }
}
