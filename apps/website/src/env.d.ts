interface ImportMetaEnv {
  /** Where a chapter's site is, `{slug}` standing in for its slug (build-vars.mjs). */
  readonly CHAPTER_ORIGIN: string;
  /** Where the wiki is (build-vars.mjs). */
  readonly WIKI_ORIGIN: string;
  /** The board's address, as the governance page shows it (build-vars.mjs). */
  readonly BOARD_EMAIL: string;
  /** The executive director's address, as the governance page shows it (build-vars.mjs). */
  readonly EXECUTIVE_DIRECTOR_EMAIL: string;
  /** Where privacy requests go, as the privacy policy shows it (build-vars.mjs). */
  readonly PRIVACY_EMAIL: string;
}
