// The donation form's work, apart from its page (src/pages/donate.astro): reading what was sent
// and keeping it in the database, before the donor pays on Squarespace. Squarespace's donation
// block takes the payment, amount and frequency included, but can't ask what the gift is for or
// how it's listed, so that's kept here (packages/database, migration 0029).

import { SQUARESPACE } from "@sortitionusa/astro/organization/squarespace";
import { EMAIL_ADDRESS } from "./emailAddress.mjs";
import { formText } from "./form";

/** The Squarespace page whose donation block takes the payment. */
export const SQUARESPACE_DONATION = `${SQUARESPACE}/give`;

export const AMOUNTS = [10, 25, 42, 100] as const;
export const FREQUENCIES = ["monthly", "once"] as const;
export const LISTINGS = ["named", "anonymous", "tribute"] as const;
export const TRIBUTE_TYPES = ["In honor of", "In memory of", "On behalf of"] as const;

export interface Pledge {
  fund: "general" | "chapter";
  /** The chapter's slug, when `fund` is "chapter"; otherwise "". */
  chapter: string;
  listing: (typeof LISTINGS)[number];
  display: string;
  tributeType: (typeof TRIBUTE_TYPES)[number];
  tributeName: string;
  amount: (typeof AMOUNTS)[number];
  frequency: (typeof FREQUENCIES)[number];
  email: string;
}

export type PledgeField = keyof Pledge;

/** A pledge as the form starts, before the donor chooses. */
export const EMPTY_PLEDGE: Pledge = {
  fund: "general",
  chapter: "",
  listing: "named",
  display: "",
  tributeType: TRIBUTE_TYPES[0],
  tributeName: "",
  amount: 42,
  frequency: "monthly",
  email: "",
};

// The most each text takes, as the form's maxlength says too.
export const LIMITS = { display: 100, tributeName: 100, email: 254 } as const;

// One of a fixed set of choices, or the first if the form sent anything else; a choice can only
// be off by someone writing the request themselves.
const oneOf = <T extends string | number>(choices: readonly T[], sent: string): T =>
  choices.find((choice) => String(choice) === sent) ?? choices[0]!;

/**
 * What a sent form holds, trimmed, and what's wrong with it, by field; none wrong is `{}`.
 * `chapters` are the slugs a gift can go to.
 */
export function readPledge(
  form: FormData,
  chapters: readonly string[],
): { values: Pledge; errors: Partial<Record<PledgeField, string>> } {
  const text = (name: PledgeField) => formText(form, name);
  const fund = oneOf(["general", "chapter"] as const, text("fund"));
  const listing = oneOf(LISTINGS, text("listing"));
  const values: Pledge = {
    fund,
    chapter: fund === "chapter" ? text("chapter") : "",
    listing,
    display: listing === "named" ? text("display") : "",
    tributeType: oneOf(TRIBUTE_TYPES, text("tributeType")),
    tributeName: listing === "tribute" ? text("tributeName") : "",
    amount: oneOf(AMOUNTS, text("amount")),
    frequency: oneOf(FREQUENCIES, text("frequency")),
    email: text("email"),
  };
  const errors: Partial<Record<PledgeField, string>> = {};
  if (fund === "chapter" && !chapters.includes(values.chapter)) errors.chapter = "Choose a chapter.";
  for (const field of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    if (values[field].length > LIMITS[field]) errors[field] = `Keep this under ${LIMITS[field]} characters.`;
  }
  if (listing === "tribute" && !values.tributeName) errors.tributeName = "Add the name you're giving in.";
  if (!values.email) errors.email = "This is required.";
  else if (!errors.email && !EMAIL_ADDRESS.test(values.email)) {
    errors.email = "Enter an email address, like name@example.com.";
  }
  return { values, errors };
}

/** Keeps a pledge. */
export async function savePledge(db: D1Database, pledge: Pledge): Promise<void> {
  const tribute = pledge.listing === "tribute";
  await db
    .prepare(
      `INSERT INTO donation_pledges
         (fund, chapter_id, listing, display_name, tribute_type, tribute_name, amount, frequency, email)
       VALUES (?, (SELECT id FROM chapters WHERE slug = ?), ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      pledge.fund,
      pledge.fund === "chapter" ? pledge.chapter : null,
      pledge.listing,
      pledge.display || null,
      tribute ? pledge.tributeType : null,
      tribute ? pledge.tributeName : null,
      pledge.amount,
      pledge.frequency,
      pledge.email,
    )
    .run();
}
