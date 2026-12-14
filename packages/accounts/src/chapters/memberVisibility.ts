/**
 * Whether a chapter's members are shown — its roster on its page, its count on the main website's
 * chapter map — given how many it has: once there are more than five, except in local
 * development, where a chapter's few seeded members still show what the pages look like.
 */
export const MEMBERS_SHOWN_ABOVE = 5;

export function showsMembers(count: number, deployment: string): boolean {
  return deployment === "local" || count > MEMBERS_SHOWN_ABOVE;
}
