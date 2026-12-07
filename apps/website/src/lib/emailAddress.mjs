// The same rough test a browser's type="email" makes: something, an @, something with a dot.
// Shared by the contact form (contact.ts) and the build's check of the pages' addresses
// (build-vars.mjs), which runs in Node and can't import TypeScript.
export const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
