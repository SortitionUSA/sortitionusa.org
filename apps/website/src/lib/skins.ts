export const defaultSkin = "mushroom-forest";

// A --dot style for the index-th of a series of dots, cycling through the skin's five color
// groups' dark shades, as the logo's dots do.
export const dotColor = (index: number) => `--dot: var(--color-${(index % 5) + 1}-dark)`;
