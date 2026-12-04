import { Refusal } from "../refusal";

/**
 * What a block on an address matches: the address lowercased, with any
 * `+tag` taken off its local part. Mail providers deliver `name+anything@` to
 * `name@`, so one inbox answers to endless addresses; blocking only the one
 * revoked would leave the same person a fresh address per sign-up.
 *
 * Only the tag goes. A local part that is nothing but a tag ("+x@") keeps it
 * rather than reducing to "@domain", and nothing provider-specific (Gmail's
 * ignored dots, say) is undone.
 */
export function emailBlockKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at < 0) return normalized;
  const local = normalized.slice(0, at);
  const untagged = local.split("+")[0];
  return `${untagged || local}${normalized.slice(at)}`;
}

/** Thrown where a role would be granted to an address whose membership was revoked. */
export class BlockedEmailError extends Refusal {
  constructor() {
    super("That address's membership was revoked, and it can't be given a role.");
  }
}
