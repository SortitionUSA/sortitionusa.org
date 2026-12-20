import { MAX_EMAILS_AT_ONCE, senderOf, sendEmails, type Email } from "@sortitionusa/astro/email/send";
import { claimInvitees, listEmails, ownerOf, releaseInvitees } from "../db/selections";
import type { SelectionRow } from "../db/types";
import { noticeEmail, type NoticeEnv } from "./notices";

/** What emailing a selection's members needs: where its page is, besides what sending takes. */
export interface SelectionNoticeScope {
  env: NoticeEnv;
  waitUntil: (promise: Promise<unknown>) => void;
  selectionUrl: string;
}

export function invitation(to: string, selection: SelectionRow, selectionUrl: string) {
  const owner = ownerOf(selection);
  return noticeEmail(
    to,
    {
      heading: `${owner} selection: ${selection.title}`,
      sentence:
        selection.participation === "opt_in"
          ? `${owner} is choosing members at random. To be included, say you want to take part.`
          : `${owner} is choosing members at random. Check whether you're included, or say you don't want to take part.`,
      button: { label: "Choose whether to take part", href: selectionUrl },
    },
    `You're getting this because you're a member of ${owner}.`,
  );
}

/** Resend takes two requests a second. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 500));

/** Sends up to MAX_EMAILS_AT_ONCE; without a key, locally, says so instead. */
async function sendSome(env: NoticeEnv, emails: Email[]): Promise<void> {
  if (env.RESEND_API_KEY) return sendEmails(env.RESEND_API_KEY, emails);
  console.info(`No RESEND_API_KEY: not sending ${emails.length} notice(s): ${emails[0]?.subject}`);
}

/**
 * How long batches go on being started: a Worker runs for 30 seconds after its response, and the last
 * may take 10 to time out and then has to be released. Whoever is left is invited by sending again.
 */
const SEND_FOR_MS = 15_000;

/**
 * Invites every member the selection is for who hasn't been invited, after the response. Those an
 * email couldn't be sent to are left uninvited, for the next press of the button.
 */
export function inviteLater(scope: SelectionNoticeScope, selection: SelectionRow): void {
  scope.waitUntil(
    invite(scope, selection).catch((error) => console.error("Couldn't send invitations", error)),
  );
}

async function invite({ env, selectionUrl }: SelectionNoticeScope, selection: SelectionRow): Promise<void> {
  const until = Date.now() + SEND_FOR_MS;
  while (Date.now() < until) {
    const members = await claimInvitees(env.DB, selection.id, MAX_EMAILS_AT_ONCE);
    if (members.length === 0) return;
    try {
      await sendSome(
        env,
        members.map(({ email }) => ({ ...senderOf(env), ...invitation(email, selection, selectionUrl) })),
      );
    } catch (error) {
      await releaseInvitees(
        env.DB,
        selection.id,
        members.map(({ id }) => id),
      );
      throw error;
    }
    await pause();
  }
}

/** Tells `userIds`, given a seat by the draw or by someone's removal, which nobody else is told of. */
export function tellSelectedLater(
  { env, waitUntil, selectionUrl }: SelectionNoticeScope,
  selection: SelectionRow,
  userIds: readonly string[],
): void {
  if (userIds.length === 0) return;
  const owner = ownerOf(selection);
  const tell = async () => {
    const emails = (await listEmails(env.DB, userIds)).map((to) => ({
      ...senderOf(env),
      ...noticeEmail(
        to,
        {
          heading: `You were selected: ${selection.title}`,
          sentence: `${owner} chose you at random.`,
          button: { label: "See the selection", href: selectionUrl },
        },
        `You're getting this because you're a member of ${owner}.`,
      ),
    }));
    for (let i = 0; i < emails.length; i += MAX_EMAILS_AT_ONCE) {
      if (i > 0) await pause();
      // One batch that fails leaves the others be.
      await sendSome(env, emails.slice(i, i + MAX_EMAILS_AT_ONCE)).catch((error) =>
        console.error("Couldn't tell some of those selected", error),
      );
    }
  };
  waitUntil(tell().catch((error) => console.error("Couldn't tell those selected", error)));
}
