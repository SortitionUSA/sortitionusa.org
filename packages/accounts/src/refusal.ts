/**
 * Domain logic declining to do something for a reason the person asking
 * should be told — an address that is blocked, a revocation that would lock
 * out a global admin. The action wrappers (src/actions/_shared.ts) answer one
 * with its message, so lib code can refuse without knowing about Astro.
 */
export class Refusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
