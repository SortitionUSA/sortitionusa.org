/** Each error a visitor is shown a page for, and what its page is called. */
export const ERROR_TITLES = {
  403: "Not allowed",
  404: "Not found",
  500: "Something went wrong",
} as const;

export type ErrorStatus = keyof typeof ERROR_TITLES;
