import { fullName } from "./profile";

/**
 * Fills /join's public name from the first and last name as they're typed,
 * until the person writes one of their own. Without it the field stays as
 * the server rendered it, and a blank one is filled the same way on save
 * (actions/account.ts, becomeMember).
 */
export function followNames(firstId: string, lastId: string, publicId: string): void {
  const first = document.getElementById(firstId) as HTMLInputElement | null;
  const last = document.getElementById(lastId) as HTMLInputElement | null;
  const publicName = document.getElementById(publicId) as HTMLInputElement | null;
  if (!first || !last || !publicName) return;

  // Capped like the field itself: maxlength holds only what's typed.
  const fromNames = () =>
    fullName(first.value, last.value).slice(0, publicName.maxLength >= 0 ? publicName.maxLength : undefined);
  // Following while it is empty or still what the names would make.
  let following = publicName.value.trim() === "" || publicName.value === fromNames();
  const follow = () => {
    if (following) publicName.value = fromNames();
  };
  first.addEventListener("input", follow);
  last.addEventListener("input", follow);
  publicName.addEventListener("input", () => {
    following = publicName.value.trim() === "" || publicName.value === fromNames();
  });
}
