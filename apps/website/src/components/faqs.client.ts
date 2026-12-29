/**
 * Shows the questions with any of the chosen tags, or every question while none is chosen
 * (Faqs.astro). The choice is the address's `tag` parameters, one a tag, so the homepage can link
 * to one (src/lib/faqs.ts' faqsHref), and a choice made here can be shared.
 */
export function mountFaqs(): void {
  const root = document.querySelector<HTMLElement>("[data-faqs]");
  if (!root) return;
  const faqs = [...root.querySelectorAll<HTMLElement>("[data-faq]")];
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-faq-tag]")];
  const clear = root.querySelector<HTMLButtonElement>("[data-faq-clear]")!;
  const count = root.querySelector<HTMLElement>("[data-faq-count]")!;
  const known = new Set(buttons.map((button) => button.dataset.faqTag!));
  const chosen = new Set(new URLSearchParams(location.search).getAll("tag").filter((tag) => known.has(tag)));

  const draw = () => {
    for (const faq of faqs) {
      faq.hidden = chosen.size > 0 && !faq.dataset.faq!.split(" ").some((tag) => chosen.has(tag));
    }
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(chosen.has(button.dataset.faqTag!)));
    }
    clear.hidden = chosen.size === 0;
    const showing = faqs.filter((faq) => !faq.hidden).length;
    count.textContent = chosen.size > 0 ? `${showing} of ${faqs.length} questions` : "";
  };

  const choose = () => {
    draw();
    const url = new URL(location.href);
    url.searchParams.delete("tag");
    for (const tag of chosen) url.searchParams.append("tag", tag);
    history.replaceState(history.state, "", url);
  };

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const tag = button.dataset.faqTag!;
      if (!chosen.delete(tag)) chosen.add(tag);
      choose();
      // Pressed in an answer, it may have hidden its own question, and the focus with it. The
      // buttons above the list come first.
      if (button.closest("[data-faq][hidden]"))
        buttons.find((other) => other.dataset.faqTag === tag)!.focus();
    });
  }
  clear.addEventListener("click", () => {
    chosen.clear();
    choose();
    // The button has just hidden itself, which would drop the focus to the top of the page.
    buttons[0]?.focus();
  });

  for (const controls of root.querySelectorAll<HTMLElement>("[data-faq-controls]")) controls.hidden = false;
  draw();
}
