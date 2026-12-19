// The donation form's work, apart from its page (src/pages/donate.astro) and Stripe's webhook
// (src/pages/donate/stripe-webhook.ts): reading what was sent, keeping it in the database, the
// Stripe Checkout Session the donor pays through, and recording what Stripe says was paid
// (packages/database, migration 0048; README.md, "The donation form").

import { formText } from "./form";
import { createCheckoutSession } from "./stripe";
import { NOT_A_PERSON, isPerson } from "./turnstile";

// The amounts offered as buttons, in dollars; "other" takes any amount within the limits below.
export const AMOUNTS = [10, 25, 42, 100] as const;
export const FUNDS = ["general", "chapter"] as const;
export const FREQUENCIES = ["monthly", "once"] as const;
export const LISTINGS = ["named", "anonymous", "tribute"] as const;
export const TRIBUTE_TYPES = ["In honor of", "In memory of", "On behalf of"] as const;

// The least and most another amount can be, in dollars. The least keeps the form from being
// used to test stolen cards with small charges; the most catches a mistyped zero, and a gift
// bigger than that is one to arrange with the organization.
export const MIN_AMOUNT = 5;
export const MAX_AMOUNT = 50_000;

export interface Pledge {
  fund: (typeof FUNDS)[number];
  /** The chapter's slug, when `fund` is "chapter"; otherwise "". */
  chapter: string;
  listing: (typeof LISTINGS)[number];
  display: string;
  tributeType: (typeof TRIBUTE_TYPES)[number];
  tributeName: string;
  /** One of AMOUNTS, as text, or "other" for `otherAmount`. */
  amount: string;
  /** What the donor typed for another amount, in dollars. */
  otherAmount: string;
  frequency: (typeof FREQUENCIES)[number];
}

export type PledgeField = keyof Pledge;

/** What's wrong with a sent form, by field; none wrong is `{}`. */
export type PledgeErrors = Partial<Record<PledgeField, string>>;

/** A pledge as the form starts, before the donor chooses. */
export const EMPTY_PLEDGE: Pledge = {
  fund: "general",
  chapter: "",
  listing: "named",
  display: "",
  tributeType: TRIBUTE_TYPES[0],
  tributeName: "",
  amount: "42",
  otherAmount: "",
  frequency: "monthly",
};

// The most each text takes, as the form's maxlength says too.
export const LIMITS = { display: 100, tributeName: 100, otherAmount: 12 } as const;

// One of a fixed set of choices, or `otherwise`, the first unless given, if it was sent anything
// else: from the form, only by someone writing the request themselves.
const oneOf = <T extends string>(choices: readonly T[], sent: string | null, otherwise = choices[0]!): T =>
  choices.find((choice) => choice === sent) ?? otherwise;

/** Dollars as a donor might type them — "50", "$1,000", "12.50" — in cents, or null if they aren't. */
export function parseDollars(text: string): number | null {
  const match = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]!.replace(/,/g, "")) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
}

/**
 * The form as a link chooses it, as the chapters page's Sponsor buttons and sponsorship levels
 * do: `chapter` by name, `fund`, `amount` in whole dollars and `frequency`. `chapters` are the
 * ones a gift can go to. Anything else a link says, or an amount outside the limits, is left as
 * the form starts.
 */
export function pledgeFromLink(
  params: URLSearchParams,
  chapters: readonly { slug: string; name: string }[],
): Pledge {
  const pledge: Pledge = {
    ...EMPTY_PLEDGE,
    fund: oneOf(FUNDS, params.get("fund"), EMPTY_PLEDGE.fund),
    frequency: oneOf(FREQUENCIES, params.get("frequency"), EMPTY_PLEDGE.frequency),
  };
  const chapter = chapters.find(({ name }) => name === params.get("chapter"));
  if (chapter) Object.assign(pledge, { fund: "chapter", chapter: chapter.slug });
  const amount = params.get("amount") ?? "";
  const dollars = /^\d+$/.test(amount) ? Number(amount) : NaN;
  if (dollars >= MIN_AMOUNT && dollars <= MAX_AMOUNT) {
    const preset = (AMOUNTS as readonly number[]).includes(dollars);
    Object.assign(pledge, {
      amount: preset ? String(dollars) : "other",
      otherAmount: preset ? "" : String(dollars),
    });
  }
  return pledge;
}

/**
 * What a sent form holds, trimmed; what it gives, in cents; and what's wrong with it, by field,
 * none wrong being `{}`. `chapters` are the slugs a gift can go to.
 */
export function readPledge(
  form: FormData,
  chapters: readonly string[],
): { values: Pledge; cents: number; errors: PledgeErrors } {
  const text = (name: PledgeField) => formText(form, name);
  const fund = oneOf(FUNDS, text("fund"));
  const listing = oneOf(LISTINGS, text("listing"));
  const amount = oneOf([...AMOUNTS.map(String), "other"], text("amount"));
  const values: Pledge = {
    fund,
    // One no longer offered is dropped, so the form asks again rather than choosing another.
    chapter: fund === "chapter" && chapters.includes(text("chapter")) ? text("chapter") : "",
    listing,
    display: listing === "named" ? text("display") : "",
    tributeType: oneOf(TRIBUTE_TYPES, text("tributeType")),
    tributeName: listing === "tribute" ? text("tributeName") : "",
    amount,
    otherAmount: amount === "other" ? text("otherAmount") : "",
    frequency: oneOf(FREQUENCIES, text("frequency")),
  };
  const errors: PledgeErrors = {};
  if (fund === "chapter" && !values.chapter) errors.chapter = "Choose a chapter.";
  for (const field of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    if (values[field].length > LIMITS[field]) errors[field] = `Keep this under ${LIMITS[field]} characters.`;
  }
  if (listing === "tribute" && !values.tributeName) errors.tributeName = "Add the name you're giving in.";

  let cents = Number(amount) * 100;
  if (amount === "other") {
    const parsed = parseDollars(values.otherAmount);
    cents = parsed ?? 0;
    if (!values.otherAmount) errors.otherAmount = "Enter an amount.";
    else if (parsed === null && !errors.otherAmount)
      errors.otherAmount = "Enter an amount in dollars, like 50.";
    else if (cents < MIN_AMOUNT * 100 || cents > MAX_AMOUNT * 100) {
      errors.otherAmount = `Enter an amount from $${MIN_AMOUNT} to $${MAX_AMOUNT.toLocaleString("en-US")}.`;
    }
  }
  return { values, cents, errors };
}

/** Keeps a pledge, returning its reference, before the donor pays. */
export async function savePledge(db: D1Database, pledge: Pledge, cents: number): Promise<string> {
  const reference = crypto.randomUUID();
  const tribute = pledge.listing === "tribute";
  await db
    .prepare(
      `INSERT INTO donation_pledges
         (reference, fund, chapter_id, listing, display_name, tribute_type, tribute_name, amount_cents, frequency)
       VALUES (?, ?, (SELECT id FROM chapters WHERE slug = ?), ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      reference,
      pledge.fund,
      pledge.fund === "chapter" ? pledge.chapter : null,
      pledge.listing,
      pledge.display || null,
      tribute ? pledge.tributeType : null,
      tribute ? pledge.tributeName : null,
      cents,
      pledge.frequency,
    )
    .run();
  return reference;
}

// Marks what this site sends to Stripe, as the account takes other payments too (Substack's):
// the webhook acts only on events that carry it.
export const SOURCE = "sortitionusa-website";

/**
 * The Checkout Session a pledge is paid through, as Stripe's API takes it: a one-time payment,
 * or a subscription billed monthly. `origin` is this site's, for Stripe to send the donor back
 * to; `chapterName` is the chapter's name, shown on Stripe's page, when the gift is for one.
 */
export function checkoutParams(
  reference: string,
  pledge: Pledge,
  cents: number,
  origin: string,
  chapterName?: string,
): Record<string, string> {
  const monthly = pledge.frequency === "monthly";
  const metadata = { pledge: reference, source: SOURCE };
  const params: Record<string, string> = {
    mode: monthly ? "subscription" : "payment",
    client_reference_id: reference,
    success_url: `${origin}/donate?thanks`,
    cancel_url: `${origin}/donate`,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(cents),
    "line_items[0][price_data][product_data][name]": "Donation to Sortition USA",
  };
  if (chapterName) params["line_items[0][price_data][product_data][description]"] = chapterName;
  for (const [key, value] of Object.entries(metadata)) {
    params[`metadata[${key}]`] = value;
    // On the subscription or payment too, so each month's invoice carries it.
    params[`${monthly ? "subscription_data" : "payment_intent_data"}[metadata][${key}]`] = value;
  }
  if (monthly) params["line_items[0][price_data][recurring][interval]"] = "month";
  else params.submit_type = "donate";
  return params;
}

/** What a sent form comes to: Stripe's page to pay on, or the form again, with what's wrong. */
export type Sent = { pay: string } | { values: Pledge; errors: PledgeErrors; problem: string };

/**
 * Takes a sent form: checks it and that a person sent it, keeps it as a pledge, and starts the
 * Checkout Session its donor pays through. `chapters` are the ones a gift can go to; the secrets
 * are the environment's, and without Stripe's nothing is kept.
 */
export async function sendPledge(
  request: Request,
  chapters: readonly { slug: string; name: string }[],
  db: D1Database,
  secrets: { STRIPE_SECRET_KEY?: string | undefined; TURNSTILE_SECRET_KEY?: string | undefined },
): Promise<Sent> {
  const form = await request.formData();
  const { values, cents, errors } = readPledge(
    form,
    chapters.map(({ slug }) => slug),
  );
  const again = (problem: string) => ({ values, errors, problem });
  if (Object.keys(errors).length > 0) return again("Check the fields marked below.");
  if (!(await isPerson(secrets.TURNSTILE_SECRET_KEY, form, request))) return again(NOT_A_PERSON);
  if (!secrets.STRIPE_SECRET_KEY) return again("Payments aren't set up here.");
  try {
    const reference = await savePledge(db, values, cents);
    const chapterName = chapters.find(({ slug }) => slug === values.chapter)?.name;
    const origin = new URL(request.url).origin;
    const session = await createCheckoutSession(
      secrets.STRIPE_SECRET_KEY,
      checkoutParams(reference, values, cents, origin, chapterName),
    );
    return { pay: session.url };
  } catch (error) {
    console.error("Couldn't start paying a pledge", error);
    return again("Your gift didn't go through. Try again in a little while.");
  }
}

// The parts of Stripe's events this reads.
interface Metadata {
  pledge?: string;
  source?: string;
}
interface CheckoutSession {
  id: string;
  mode: "payment" | "subscription" | "setup";
  payment_status: "paid" | "unpaid" | "no_payment_required";
  amount_total: number | null;
  payment_intent: string | null;
  subscription: string | null;
  customer_details: { email: string | null; name: string | null } | null;
  metadata: Metadata | null;
}
interface Invoice {
  id: string;
  amount_paid: number;
  // Where an invoice's subscription metadata is, in Stripe's API versions from 2025 and before.
  parent?: { subscription_details?: { metadata?: Metadata | null } | null } | null;
  subscription_details?: { metadata?: Metadata | null } | null;
}
export interface StripeEvent {
  type: string;
  /** When it happened, in seconds, the same however late or often Stripe sends it. */
  created: number;
  data: { object: unknown };
}

/** The id of the pledge an event's metadata names, or null if this site didn't send it or has no such pledge. */
async function pledgeOf(db: D1Database, metadata: Metadata | null | undefined): Promise<number | null> {
  if (metadata?.source !== SOURCE) return null;
  const reference = metadata.pledge ?? "";
  const row = await db
    .prepare("SELECT id FROM donation_pledges WHERE reference = ?")
    .bind(reference)
    .first<{ id: number }>();
  // Expected once a database is reset, whose monthly gifts Stripe still bills; otherwise money
  // the site has lost track of.
  if (!row) console.error(`Stripe paid a pledge this database doesn't have: ${reference}`);
  return row?.id ?? null;
}

const payment = (db: D1Database, pledgeId: number, stripeId: string, cents: number, paidAt: number) =>
  db
    .prepare(
      `INSERT INTO donation_payments (pledge_id, stripe_id, amount_cents, paid_at)
       VALUES (?, ?, ?, datetime(?, 'unixepoch'))
       ON CONFLICT (stripe_id) DO NOTHING`,
    )
    .bind(pledgeId, stripeId, cents, paidAt);

/**
 * Records what a Stripe event says of a pledge: who paid it, and each payment. Ignores events
 * this site didn't start, and adds nothing for an event Stripe sends again.
 */
export async function recordStripeEvent(db: D1Database, event: StripeEvent): Promise<void> {
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as CheckoutSession;
    const pledgeId = await pledgeOf(db, session.metadata);
    if (pledgeId === null) return;
    const paidBy = db
      .prepare(
        `UPDATE donation_pledges
         SET checkout_session_id = ?, subscription_id = COALESCE(?, subscription_id),
             email = COALESCE(?, email), name = COALESCE(?, name)
         WHERE id = ?`,
      )
      .bind(
        session.id,
        session.subscription,
        session.customer_details?.email ?? null,
        session.customer_details?.name ?? null,
        pledgeId,
      );
    // A monthly gift's payments, the first included, come as its invoices, below. Both writes
    // go in one batch, which D1 runs as one transaction.
    const statements = [paidBy];
    if (session.mode === "payment" && session.payment_status === "paid" && session.payment_intent) {
      statements.push(
        payment(db, pledgeId, session.payment_intent, session.amount_total ?? 0, event.created),
      );
    }
    await db.batch(statements);
  } else if (event.type === "invoice.paid") {
    const invoice = event.data.object as Invoice;
    const pledgeId = await pledgeOf(
      db,
      invoice.parent?.subscription_details?.metadata ?? invoice.subscription_details?.metadata,
    );
    if (pledgeId === null) return;
    await payment(db, pledgeId, invoice.id, invoice.amount_paid, event.created).run();
  }
}
