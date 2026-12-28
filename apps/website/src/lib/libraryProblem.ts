import { isInputError, type ActionError } from "astro:actions";
import { tooLargeMessage } from "@sortitionusa/accounts/accounts/imageType";
import { MAX_LIBRARY_IMAGE_BYTES } from "./library";

/** Why a form of LibraryFields.astro was refused, in one line; undefined if it wasn't. */
export function libraryProblem(error: ActionError | undefined): string | undefined {
  if (!error) return undefined;
  if (isInputError(error)) return Object.values(error.fields).flat()[0];
  // Astro refuses a body over its limit before the action reads it, in its own words.
  return error.code === "CONTENT_TOO_LARGE" ? tooLargeMessage(MAX_LIBRARY_IMAGE_BYTES) : error.message;
}
