/**
 * A Lotty Dot's color for the nth of a set, as `--dot`: the skin's color groups in turn, each
 * in its main shade, as the drawings in src/assets/dots fill their dots. (portrait.ts's
 * dotColor gives the dark shade instead, which carries white text.)
 */
export const lottyColor = (index: number) => `--dot: var(--color-${(index % 5) + 1})`;
