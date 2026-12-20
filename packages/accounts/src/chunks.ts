/**
 * `items` in runs of at most `size`, for a statement each: D1 takes at most
 * 2 MB as one bound value.
 */
export function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
