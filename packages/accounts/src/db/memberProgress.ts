import { newId } from "../ids";

/**
 * What a member has done to get involved (migration 0048): the items they've ticked off, the
 * invites they've sent and how they said they'd contribute, and those counted across every
 * member for the main website's /admin/metrics. Every write is scoped to one user id, from the
 * session, as every write to an account is.
 */

/** The longest an "other" contribution may be, as the sign-up form's maxlength says too. */
export const MAX_CONTRIBUTION_OTHER = 500;

/** The items the user has ticked off, of those asked about. */
export async function listCheckedItems(
  db: D1Database,
  userId: string,
  items: readonly string[],
): Promise<Set<string>> {
  if (items.length === 0) return new Set();
  const { results } = await db
    .prepare(
      `SELECT item FROM member_checklist WHERE user_id = ? AND item IN (${items.map(() => "?").join(", ")})`,
    )
    .bind(userId, ...items)
    .all<{ item: string }>();
  return new Set(results.map((row) => row.item));
}

/** Ticks an item off for the user, or unticks it. */
export async function setItemChecked(
  db: D1Database,
  userId: string,
  item: string,
  checked: boolean,
): Promise<void> {
  await (
    checked
      ? db.prepare("INSERT OR IGNORE INTO member_checklist (user_id, item) VALUES (?, ?)").bind(userId, item)
      : db.prepare("DELETE FROM member_checklist WHERE user_id = ? AND item = ?").bind(userId, item)
  ).run();
}

/** Records an invite the user sent, by how many addresses it went to. */
export async function recordInvite(db: D1Database, userId: string, recipients: number): Promise<void> {
  if (recipients < 1) return;
  await db
    .prepare("INSERT INTO member_invites (id, user_id, recipients) VALUES (?, ?, ?)")
    .bind(newId(), userId, recipients)
    .run();
}

/** How many people the user has invited, across all their invites. */
export async function countInvited(db: D1Database, userId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COALESCE(SUM(recipients), 0) AS invited FROM member_invites WHERE user_id = ?")
    .bind(userId)
    .first<{ invited: number }>();
  return row?.invited ?? 0;
}

export interface Contribution {
  volunteering: boolean;
  recruiting: boolean;
  donating: boolean;
  other: string | null;
}

/** Saves how the user said they'll contribute, replacing what they said before. */
export async function saveContribution(
  db: D1Database,
  userId: string,
  contribution: Contribution,
): Promise<void> {
  const other = contribution.other?.trim().slice(0, MAX_CONTRIBUTION_OTHER) || null;
  await db
    .prepare(
      `INSERT INTO member_contributions (user_id, volunteering, recruiting, donating, other)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET volunteering = excluded.volunteering,
         recruiting = excluded.recruiting, donating = excluded.donating, other = excluded.other,
         answered_at = datetime('now')`,
    )
    .bind(
      userId,
      contribution.volunteering ? 1 : 0,
      contribution.recruiting ? 1 : 0,
      contribution.donating ? 1 : 0,
      other,
    )
    .run();
}

export interface MemberMetrics {
  members: number;
  newMembers30: number;
  activeMembers30: number;
  subscribers: number;
  /** How many members have ticked off each item, by item. */
  checked: Map<string, number>;
  invites: { sent: number; people: number; members: number; membersAtGoal: number };
  contributions: {
    answered: number;
    volunteering: number;
    recruiting: number;
    donating: number;
    other: number;
  };
  /** How many members have volunteered for at least one team. */
  volunteers: number;
}

const MEMBER = `SELECT DISTINCT user_id FROM user_roles WHERE chapter_id IS NULL AND role = 'member'`;

/**
 * The counts /admin/metrics shows, over national members only, so a revoked account's rows don't
 * count. `inviteGoal` is how many people a member
 * is asked to invite, as the members' home asks.
 */
export async function memberMetrics(db: D1Database, inviteGoal: number): Promise<MemberMetrics> {
  const [totals, checked, invites, contributions, subscribers] = await db.batch([
    db.prepare(
      `SELECT COUNT(*) AS members,
         SUM(users.created_at >= datetime('now', '-30 days')) AS new_members,
         SUM(users.last_login_at >= datetime('now', '-30 days')) AS active_members,
         (SELECT COUNT(DISTINCT user_id) FROM user_teams WHERE user_id IN (${MEMBER})) AS volunteers
       FROM users WHERE id IN (${MEMBER})`,
    ),
    db.prepare(
      `SELECT item, COUNT(*) AS members FROM member_checklist WHERE user_id IN (${MEMBER}) GROUP BY item`,
    ),
    db
      .prepare(
        `SELECT COUNT(*) AS sent, COALESCE(SUM(recipients), 0) AS people,
           (SELECT COUNT(*) FROM (SELECT user_id FROM member_invites WHERE user_id IN (${MEMBER})
              GROUP BY user_id)) AS members,
           (SELECT COUNT(*) FROM (SELECT user_id FROM member_invites WHERE user_id IN (${MEMBER})
              GROUP BY user_id HAVING SUM(recipients) >= ?)) AS at_goal
         FROM member_invites WHERE user_id IN (${MEMBER})`,
      )
      .bind(inviteGoal),
    db.prepare(
      `SELECT COUNT(*) AS answered, COALESCE(SUM(volunteering), 0) AS volunteering,
         COALESCE(SUM(recruiting), 0) AS recruiting, COALESCE(SUM(donating), 0) AS donating,
         COUNT(other) AS other
       FROM member_contributions WHERE user_id IN (${MEMBER})`,
    ),
    db.prepare(
      `SELECT COUNT(DISTINCT email) AS subscribers FROM newsletter_confirmations WHERE confirmed_at IS NOT NULL`,
    ),
  ]);
  const total = totals!.results[0] as {
    members: number;
    new_members: number | null;
    active_members: number | null;
    volunteers: number;
  };
  const invite = invites!.results[0] as { sent: number; people: number; members: number; at_goal: number };
  const contribution = contributions!.results[0] as MemberMetrics["contributions"];
  return {
    members: total.members,
    newMembers30: total.new_members ?? 0,
    activeMembers30: total.active_members ?? 0,
    volunteers: total.volunteers,
    subscribers: (subscribers!.results[0] as { subscribers: number }).subscribers,
    checked: new Map(
      (checked!.results as { item: string; members: number }[]).map((row) => [row.item, row.members]),
    ),
    invites: {
      sent: invite.sent,
      people: invite.people,
      members: invite.members,
      membersAtGoal: invite.at_goal,
    },
    contributions: contribution,
  };
}
