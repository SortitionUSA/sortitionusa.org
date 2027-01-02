import advantages from "../data/advantages.json";
import faqs from "../data/faqs.json";
import type { Inline } from "./inline";

// The sortition page's questions (src/data/faqs.json), each tagged with the advantages of
// sortition it bears on (src/data/advantages.json, which the homepage lists), and naming the
// library's items that go deeper by their ids in `library_items`.

/** An item of the library, by its id, or one chapter of a book there. */
export type Citation = string | { id: string; chapter: number };

export const citedId = (citation: Citation) => (typeof citation === "string" ? citation : citation.id);

export interface Faq {
  question: string;
  tags: string[];
  answer: Inline[];
  library: Citation[];
}

export const FAQS: Faq[] = faqs;

/** The advantages some question is tagged with, in the homepage's order. */
export const FAQ_TAGS = advantages.filter(({ id }) => FAQS.some(({ tags }) => tags.includes(id)));

/** The sortition page's questions, showing only those tagged `tag`. faqs.client.ts reads it. */
export const faqsHref = (tag: string) => `/sortition?tag=${tag}#faqs`;
