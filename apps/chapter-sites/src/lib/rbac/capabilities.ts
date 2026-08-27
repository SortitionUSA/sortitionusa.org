import type { Role } from "../db/types";

export type Capability =
  | "global.chapters.manage"
  | "global.roles.grant"
  | "chapter.roles.grant"
  | "chapter.events.manage"
  | "chapter.content.edit"
  | "chapter.settings.manage";

export const CHAPTER_ROLE_CAPABILITIES: Record<Role, Capability[]> = {
  admin: ["chapter.roles.grant", "chapter.events.manage", "chapter.content.edit", "chapter.settings.manage"],
  coordinator: ["chapter.events.manage"],
  editor: ["chapter.content.edit", "chapter.settings.manage"],
  member: [],
};

export const GLOBAL_ROLE_CAPABILITIES: Partial<Record<Role, Capability[]>> = {
  admin: ["global.chapters.manage", "global.roles.grant"],
};

export const ADMIN_NAV_CAPABILITIES = [
  { href: "/admin/roles", label: "Roles", capability: "chapter.roles.grant" as const },
  { href: "/admin/design", label: "Design", capability: "chapter.content.edit" as const },
  { href: "/admin/events", label: "Events", capability: "chapter.events.manage" as const },
];
