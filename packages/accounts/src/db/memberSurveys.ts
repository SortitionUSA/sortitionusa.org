import {
  GENDERS,
  OTHER,
  POLITICAL_ORIENTATIONS,
  PREFER_NOT,
  RACES,
  readBirthYear,
  type Option,
} from "../accounts/demographics";
import { US_STATE_CODES } from "../chapters/states";

/**
 * What a member told us about themselves (migrations 0032 and 0048), on /join's welcome and after
 * on /account. Every answer is optional. `gender`, `race_ethnicity` and `political_orientation`
 * are words of their own, kept beside a choice of "other" alone.
 */
const ABOUT_FIELDS = [
  "state_code",
  "location",
  "birth_year",
  "gender_choice",
  "gender",
  "races",
  "race_ethnicity",
  "political_choice",
  "political_orientation",
  "phone",
] as const;

/** What only /join asks. */
const ORIGIN_FIELDS = ["heard_from", "referrer_first_name", "referrer_last_name"] as const;

export const SURVEY_FIELDS = [...ABOUT_FIELDS, ...ORIGIN_FIELDS] as const;

type TextField = Exclude<(typeof SURVEY_FIELDS)[number], "birth_year" | "races">;

/** As stored: `races` is a JSON array of RACES' values. */
export type SurveyAnswers = Record<TextField | "races", string | null> & { birth_year: number | null };
export type AboutAnswers = Pick<SurveyAnswers, (typeof ABOUT_FIELDS)[number]>;

/** The longest answer kept to any one question. */
export const MAX_SURVEY_ANSWER_LENGTH = 200;

/** Where someone heard of Sortition USA, as the Squarespace form offered it. */
export const HEARD_FROM_OPTIONS = [
  "TikTok",
  "YouTube",
  "Twitter/X",
  "Substack",
  "Instagram",
  "Other social media",
  "Word of mouth",
  "Google search",
  "Sortition Foundation website",
  "Booth/flyer",
  "Other",
] as const;

/** A typed answer, trimmed and cut to length, blank as null. */
function readText(form: FormData, field: string): string | null {
  const value = form.get(field);
  const text = Array.from(typeof value === "string" ? value.trim() : "")
    .slice(0, MAX_SURVEY_ANSWER_LENGTH)
    .join("")
    .trim();
  return text || null;
}

/** One of the values offered, or null. */
function readOffered(form: FormData, field: string, offered: readonly string[]): string | null {
  const value = form.get(field);
  return typeof value === "string" && offered.includes(value) ? value : null;
}

/** A choice and the words beside it: words alone are "other", and go with no other choice. */
function readChoice(
  form: FormData,
  choiceField: string,
  textField: string,
  options: readonly Option[],
): { choice: string | null; text: string | null } {
  const text = readText(form, textField);
  const choice =
    readOffered(
      form,
      choiceField,
      options.map(({ value }) => value),
    ) ?? (text ? OTHER : null);
  return { choice, text: choice === OTHER ? text : null };
}

/** The races ticked, in RACES' order. Preferring not to say is the whole answer. */
function readRaces(form: FormData): { races: string | null; text: string | null } {
  const ticked = new Set(form.getAll("races"));
  const text = readText(form, "race_ethnicity");
  if (ticked.size === 0 && text) ticked.add(OTHER);
  if (ticked.has(PREFER_NOT)) return { races: JSON.stringify([PREFER_NOT]), text: null };
  const races = RACES.map(({ value }) => value).filter((value) => ticked.has(value));
  return {
    races: races.length > 0 ? JSON.stringify(races) : null,
    text: races.includes(OTHER) ? text : null,
  };
}

/** The answers DemographicFields.astro's form sent. */
export function readAbout(form: FormData): AboutAnswers {
  const gender = readChoice(form, "gender_choice", "gender", GENDERS);
  const politics = readChoice(form, "political_choice", "political_orientation", POLITICAL_ORIENTATIONS);
  const { races, text: race } = readRaces(form);
  return {
    state_code: readOffered(form, "state_code", US_STATE_CODES),
    location: readText(form, "location"),
    birth_year: readBirthYear(readText(form, "birth_year") ?? ""),
    gender_choice: gender.choice,
    gender: gender.text,
    races,
    race_ethnicity: race,
    political_choice: politics.choice,
    political_orientation: politics.text,
    phone: readText(form, "phone"),
  };
}

/** Everything /join's welcome sent. */
export function readSurvey(form: FormData): SurveyAnswers {
  return {
    ...readAbout(form),
    heard_from: readOffered(form, "heard_from", HEARD_FROM_OPTIONS),
    referrer_first_name: readText(form, "referrer_first_name"),
    referrer_last_name: readText(form, "referrer_last_name"),
  };
}

/** The races stored, as a list. */
export function racesOf(answers: Pick<SurveyAnswers, "races">): string[] {
  return answers.races ? (JSON.parse(answers.races) as string[]) : [];
}

/**
 * Keeps a signed-in member's answers, replacing any they gave before to the same questions. Scoped
 * to one user id from the session. `confirmed_at` is what lets a selection group them by these:
 * both forms say that is what the answers are for, which the forms before them did not.
 */
export async function saveMemberSurvey(
  db: D1Database,
  userId: string,
  answers: AboutAnswers & Partial<SurveyAnswers>,
): Promise<void> {
  const fields = SURVEY_FIELDS.filter((field) => answers[field] !== undefined);
  await db
    .prepare(
      `INSERT INTO member_surveys (user_id, ${fields.join(", ")}, submitted_at, confirmed_at)
       VALUES (?, ${fields.map(() => "?").join(", ")}, datetime('now'), datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET ${fields.map((f) => `${f} = excluded.${f}`).join(", ")},
         submitted_at = excluded.submitted_at, confirmed_at = excluded.confirmed_at`,
    )
    .bind(userId, ...fields.map((field) => answers[field] ?? null))
    .run();
}

/** What an account has said about itself, or null for nothing. */
export async function getAboutAnswers(
  db: D1Database,
  userId: string,
): Promise<(AboutAnswers & { confirmed_at: string | null }) | null> {
  return db
    .prepare(`SELECT ${ABOUT_FIELDS.join(", ")}, confirmed_at FROM member_surveys WHERE user_id = ?`)
    .bind(userId)
    .first();
}
