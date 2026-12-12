/**
 * The optional questionnaire /join asks a new member (migration 0032), as the Squarespace site's
 * /members form asked it. Every answer is optional.
 */
export const SURVEY_FIELDS = [
  "location",
  "political_orientation",
  "gender",
  "race_ethnicity",
  "phone",
  "heard_from",
  "referrer_first_name",
  "referrer_last_name",
] as const;

export type SurveyField = (typeof SURVEY_FIELDS)[number];
export type SurveyAnswers = Record<SurveyField, string | null>;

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

/** The answers a form sent: each trimmed and cut to length, blank as null; `heard_from` only one offered. */
export function readSurvey(form: FormData): SurveyAnswers {
  const answers = {} as SurveyAnswers;
  for (const field of SURVEY_FIELDS) {
    const value = form.get(field);
    const text = Array.from(typeof value === "string" ? value.trim() : "")
      .slice(0, MAX_SURVEY_ANSWER_LENGTH)
      .join("")
      .trim();
    answers[field] = text || null;
  }
  if (!HEARD_FROM_OPTIONS.includes(answers.heard_from as (typeof HEARD_FROM_OPTIONS)[number])) {
    answers.heard_from = null;
  }
  return answers;
}

const COLUMNS = SURVEY_FIELDS.join(", ");
const values = (answers: SurveyAnswers) => SURVEY_FIELDS.map((field) => answers[field]);

/**
 * Keeps a signed-in member's answers, replacing any they gave before. Scoped to one user id from
 * the session. The token columns are from when someone could answer before signing in; nothing
 * sets them now, and this clears any a row still holds.
 */
export async function saveMemberSurvey(
  db: D1Database,
  userId: string,
  answers: SurveyAnswers,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO member_surveys (user_id, ${COLUMNS}, submitted_at)
       VALUES (?, ${SURVEY_FIELDS.map(() => "?").join(", ")}, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET ${SURVEY_FIELDS.map((f) => `${f} = excluded.${f}`).join(", ")},
         token_hash = NULL, token_expires_at = NULL, submitted_at = datetime('now')`,
    )
    .bind(userId, ...values(answers))
    .run();
}
