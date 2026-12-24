import { describe, expect, it } from "vitest";
import { opensGlobalAdmin } from "@sortitionusa/accounts/rbac/authorize";
import { GLOBAL_ROLE_CAPABILITIES } from "@sortitionusa/accounts/rbac/capabilities";
import type { Role, UserRoleRow } from "@sortitionusa/accounts/db/types";
import { adminSectionsFor } from "../../src/lib/adminSections";

describe("the account menu's link to the admin", () => {
  it.each(Object.keys(GLOBAL_ROLE_CAPABILITIES) as Role[])(
    "is a global %s's exactly when some page of it is",
    (role) => {
      const roles = [{ chapter_id: null, role } as UserRoleRow];
      expect(opensGlobalAdmin(roles)).toBe(adminSectionsFor(roles).length > 0);
    },
  );
});
