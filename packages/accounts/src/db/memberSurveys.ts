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
const ASSIGNMENTS = SURVEY_FIELDS.map((field) => `${field} = ?`).join(", ");
const values = (answers: SurveyAnswers) => SURVEY_FIELDS.map((field) => answers[field]);

/** How long a just-joined member's browser may answer the questionnaire without being signed in. */
const SURVEY_TOKEN_TTL = "+1 hour";

/**
 * Keeps a signed-in member's answers, replacing any they gave before, and ends any token their
 * row still holds. Scoped to one user id from the session.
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

/**
 * Readies the questionnaire for someone who has just joined signed out: their row, holding the
 * hash of the token their browser is given. Only ever called for an account this request made.
 */
export async function startMemberSurvey(db: D1Database, userId: string, tokenHash: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO member_surveys (user_id, token_hash, token_expires_at)
       VALUES (?, ?, datetime('now', '${SURVEY_TOKEN_TTL}'))
       ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash,
         token_expires_at = excluded.token_expires_at`,
    )
    .bind(userId, tokenHash)
    .run();
}

/**
 * Answers the questionnaire by the token startMemberSurvey issued, consuming it in the same
 * conditional UPDATE, so a token answers once and an expired one not at all. False if it named
 * no live row. A skip passes null answers, which consumes the token and keeps nothing.
 */
export async function answerMemberSurvey(
  db: D1Database,
  tokenHash: string,
  answers: SurveyAnswers | null,
): Promise<boolean> {
  const result = answers
    ? await db
        .prepare(
          `UPDATE member_surveys SET ${ASSIGNMENTS}, token_hash = NULL, token_expires_at = NULL,
             submitted_at = datetime('now')
           WHERE token_hash = ? AND token_expires_at > datetime('now')`,
        )
        .bind(...values(answers), tokenHash)
        .run()
    : await db
        .prepare(
          `UPDATE member_surveys SET token_hash = NULL, token_expires_at = NULL
           WHERE token_hash = ? AND token_expires_at > datetime('now')`,
        )
        .bind(tokenHash)
        .run();
  return result.meta.changes > 0;
}

/** Whether `tokenHash` is a live questionnaire token, without consuming it: whether to ask. */
export async function hasLiveSurveyToken(db: D1Database, tokenHash: string): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT 1 AS live FROM member_surveys WHERE token_hash = ? AND token_expires_at > datetime('now')",
    )
    .bind(tokenHash)
    .first<{ live: number }>();
  return row !== null;
}
