/** Each error a visitor is shown a page for, and what its page is called. */
export const ERROR_TITLES = {
  403: "Not allowed",
  404: "Not found",
  500: "Um... something went wrong",
} as const;

export type ErrorStatus = keyof typeof ERROR_TITLES;

/** What a thrown value says went wrong, if anything. Never its stack, which stays in the logs. */
export function errorDetails(error: unknown): string | undefined {
  const message = typeof error === "object" && error !== null && "message" in error ? error.message : error;
  return typeof message === "string" ? message.trim() || undefined : undefined;
}
