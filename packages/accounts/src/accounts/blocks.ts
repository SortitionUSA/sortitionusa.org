import { Refusal } from "../refusal";

/**
 * What a block on an address matches: the address lowercased, with any
 * `+tag` taken off its local part. Mail providers deliver `name+anything@` to
 * `name@`, so one inbox answers to endless addresses; blocking only the one
 * revoked would leave the same person a fresh address per sign-up.
 *
 * A domain that is another's alias is keyed as the one it stands for:
 * `googlemail.com` is Gmail's, so `name@googlemail.com` is `name@gmail.com`.
 *
 * Only the tag and the alias go. A local part that is nothing but a tag
 * ("+x@") keeps it rather than reducing to "@domain", and Gmail's ignored
 * dots are not undone.
 */
export function emailBlockKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at < 0) return normalized;
  const local = normalized.slice(0, at);
  const untagged = local.split("+")[0];
  const domain = normalized.slice(at + 1);
  return `${untagged || local}@${DOMAIN_ALIASES[domain] ?? domain}`;
}

/** Domains that deliver to another's inboxes, each to the domain it is keyed as. */
const DOMAIN_ALIASES: Record<string, string> = { "googlemail.com": "gmail.com" };

/**
 * The untagged addresses a key stands for: the key itself, and the same name
 * at each domain aliased to its domain. Every address with the key is one of
 * these, or one of them with a `+tag`.
 */
export function emailBlockAddresses(key: string): string[] {
  const at = key.lastIndexOf("@");
  const local = key.slice(0, at);
  const domain = key.slice(at + 1);
  const aliases = Object.keys(DOMAIN_ALIASES).filter((alias) => DOMAIN_ALIASES[alias] === domain);
  return [key, ...aliases.map((alias) => `${local}@${alias}`)];
}

/** Thrown where a role would be granted to an address whose membership was revoked. */
export class BlockedEmailError extends Refusal {
  constructor() {
    super("That address's membership was revoked, and it can't be given a role.");
  }
}
