/**
 * Shows the questions with the chosen tag, or every question while none is chosen (Faqs.astro).
 * The choice is the address's `tag` parameter, so the homepage can link to one (src/lib/faqs.ts'
 * faqsHref), and a choice made here can be shared.
 */
export function mountFaqs(): void {
  const root = document.querySelector<HTMLElement>("[data-faqs]");
  if (!root) return;
  const faqs = [...root.querySelectorAll<HTMLElement>("[data-faq]")];
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-faq-tag]")];
  const clear = root.querySelector<HTMLButtonElement>("[data-faq-clear]")!;
  const count = root.querySelector<HTMLElement>("[data-faq-count]")!;
  const asked = new URLSearchParams(location.search).get("tag");
  let chosen = buttons.some((button) => button.dataset.faqTag === asked) ? asked : null;

  const draw = () => {
    for (const faq of faqs) {
      faq.hidden = chosen !== null && !faq.dataset.faq!.split(" ").includes(chosen);
    }
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.faqTag === chosen));
    }
    clear.hidden = chosen === null;
    const showing = faqs.filter((faq) => !faq.hidden).length;
    count.textContent = chosen === null ? "" : `${showing} of ${faqs.length} questions`;
  };

  const choose = (tag: string | null) => {
    chosen = tag;
    draw();
    const url = new URL(location.href);
    if (tag === null) url.searchParams.delete("tag");
    else url.searchParams.set("tag", tag);
    history.replaceState(history.state, "", url);
  };

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const tag = button.dataset.faqTag!;
      choose(tag === chosen ? null : tag);
    });
  }
  clear.addEventListener("click", () => {
    choose(null);
    // The button has just hidden itself, which would drop the focus to the top of the page.
    buttons[0]?.focus();
  });

  for (const controls of root.querySelectorAll<HTMLElement>("[data-faq-controls]")) controls.hidden = false;
  draw();
}
