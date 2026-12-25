/** A page of this site's, fetched; an error if it hasn't `mark`, as when logged out since. */
export async function fetchPage(
  mark: string,
  url: string,
  init?: RequestInit,
): Promise<{ page: Document; url: string }> {
  const response = await fetch(url, init);
  const page = new DOMParser().parseFromString(await response.text(), "text/html");
  if (!page.querySelector(mark)) throw new Error(`No ${mark} at ${response.url}`);
  return { page, url: response.url };
}

/**
 * Sends a form holding a LibraryProblem.astro without leaving the page, so that a refusal keeps
 * what was typed and the image chosen. Answers the page it led to, which has `mark`, or null if it
 * was refused, having said why.
 */
export async function sendLibraryForm(
  form: HTMLFormElement,
  mark: string,
): Promise<{ page: Document; url: string } | null> {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const refuse = (...reason: Node[]) => {
    const problem = form.querySelector<HTMLElement>("[data-library-problem]");
    problem?.replaceChildren(...reason);
    problem?.scrollIntoView({ block: "center" });
    if (button) button.disabled = false;
    return null;
  };

  const body = new FormData(form);
  // Disabled, it keeps Enter in a field from sending the form again too.
  if (button) button.disabled = true;
  try {
    const answer = await fetchPage(mark, form.action, { method: "POST", body });
    const reason = answer.page.querySelector("[data-library-problem]")?.children;
    return reason?.length ? refuse(...reason) : answer;
  } catch {
    const failed = form.querySelector<HTMLTemplateElement>("template[data-library-failed]");
    return refuse(...(failed ? [failed.content.cloneNode(true)] : []));
  }
}
