import { emailHtml } from "@sortitionusa/astro/email/layout";
import type { Email } from "@sortitionusa/astro/email/send";
import { listTeamNoticeRecipients } from "../db/roles";
import { getTeamRoleOffer, shownRoleName } from "../db/teams";
import { getUserById } from "../db/users";
import type { NoticeScope } from "./chapterNotice";
import { sendNoticesLater } from "./notices";
import { adminLabelFor } from "./profile";

/**
 * Telling the global admins, who alone decide it, that a member offered to take a team role: each
 * gets an email, except the member, if they are one, and anyone who turned these off on /account.
 */
export interface TeamOffer {
  userId: string;
  roleId: string;
}

interface Links {
  /** The main website's /admin/teams. */
  teamsUrl: string;
  accountUrl: string;
}

/** The emails, one per global admin to tell; none if the offer was withdrawn or decided already. */
export async function teamOfferNotices(
  db: D1Database,
  { userId, roleId }: TeamOffer,
  { teamsUrl, accountUrl }: Links,
): Promise<Omit<Email, "from">[]> {
  const [offer, member, admins] = await Promise.all([
    getTeamRoleOffer(db, userId, roleId),
    getUserById(db, userId),
    listTeamNoticeRecipients(db),
  ]);
  if (!offer || !member) return [];

  const role = `${offer.team_name} Team ${shownRoleName(offer, offer.holders)}`;
  const heading = `Offer to be ${role}`;
  // With their address, which every global admin may see.
  const sentence = `${adminLabelFor(member)} offered to be ${role}. Assign or decline the offer on the Teams page.`;
  const team = encodeURIComponent(offer.team_id);
  const button = { label: "See the offer", href: `${teamsUrl}?open=${team}#team-${team}` };
  const footer = `You're getting this because you're a global admin of Sortition USA. To stop these emails, turn them off on your account page: ${accountUrl}`;
  return admins
    .filter((admin) => admin.id !== userId)
    .map((admin) => ({
      to: admin.email,
      subject: heading,
      html: emailHtml({ heading, paragraphs: [sentence], button, footer }),
      text: [heading, "", sentence, "", `${button.label}: ${button.href}`, "", footer, ""].join("\n"),
    }));
}

/** Sends teamOfferNotices after the response. */
export function tellOfTeamOfferLater(
  scope: Pick<NoticeScope, "env" | "waitUntil" | "accountUrl"> & Links,
  offer: TeamOffer,
): void {
  sendNoticesLater(scope, () => teamOfferNotices(scope.env.DB, offer, scope));
}
