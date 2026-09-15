/**
 * Types for ./restore.mjs, which is plain ESM because it is copied into the
 * built bundle rather than compiled with it (scripts/build-preview-entry.mjs).
 */
export declare function restorePreviewRequest(
  request: Request,
  env: {
    ROOT_DOMAIN?: string;
    PREVIEW_HOST_PREFIX?: string;
    PREVIEW_SHARED_SECRET?: string;
  },
): Promise<Request>;
