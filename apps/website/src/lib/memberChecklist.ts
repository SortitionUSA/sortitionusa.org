// The lists a member ticks off, kept with their account (packages/accounts' db/memberProgress.ts):
// the members' home's first steps and the chapter start guide's. Each item's id is what's stored,
// prefixed by its list, so an id here is never renamed: a renamed item starts unticked for
// everyone. /admin/metrics counts them by these labels.

export interface ChecklistItem {
  id: string;
  /** The linked words, then the rest of the line. */
  link: string;
  rest: string;
  href: string;
}

/** How many people the members' home asks each member to invite. */
export const INVITE_GOAL = 5;

export const HOME_STEPS: readonly ChecklistItem[] = [
  {
    id: "home:calendar",
    link: "View and add our calendar",
    rest: " to attend upcoming events",
    href: "#calendar",
  },
  { id: "home:discord", link: "Join our Discord community", rest: "", href: "https://discord.gg/twuDZy257k" },
  {
    id: "home:socials",
    link: "Follow and share our social media",
    rest: " to spread the word",
    href: "/subscribe",
  },
  { id: "home:invite", link: `Invite ${INVITE_GOAL} people`, rest: " to join the movement", href: "/invite" },
  { id: "home:volunteer", link: "Become a volunteer or join a team", rest: "", href: "/members/volunteer" },
  {
    id: "home:donate",
    link: "Become a recurring donor",
    rest: " and make our mission a reality",
    href: "/donate",
  },
  { id: "home:chapter", link: "Join or start a chapter", rest: " near you", href: "/chapters" },
];

/** The item the invite page ticks off by itself once a member has invited INVITE_GOAL people. */
export const INVITE_STEP = "home:invite";

/**
 * The chapter start guide's steps, by id, in its order, which src/pages/members/chapter-guide.astro
 * lays out under its Start, Establish and Lead headings. The ticks saved for a step no longer
 * here are never read.
 */
export const GUIDE_STEPS = [
  { id: "guide:launch", title: "Meet with Sortition USA" },
  { id: "guide:platform", title: "Choose a communication platform" },
  { id: "guide:page", title: "Set up your chapter page" },
  { id: "guide:first-meetup", title: "Hold your first meetup" },
  { id: "guide:meetups", title: "Schedule regular meetups" },
  { id: "guide:strategy", title: "Agree upon a strategic plan" },
  { id: "guide:event", title: "Hold an event" },
  { id: "guide:tabling", title: "Tabling" },
  { id: "guide:outreach", title: "More outreach" },
  { id: "guide:officials", title: "Meet with elected officials" },
  { id: "guide:demo-assembly", title: "Convene a demo assembly" },
  { id: "guide:assembly", title: "Convene a real civic assembly*" },
] as const;

/** Every item a member may tick off, by id, with what /admin/metrics calls it. */
export const CHECKLIST_LABELS: ReadonlyMap<string, string> = new Map([
  ...HOME_STEPS.map(({ id, link }) => [id, link] as const),
  ...GUIDE_STEPS.map(({ id, title }) => [id, `Chapter guide: ${title}`] as const),
]);
