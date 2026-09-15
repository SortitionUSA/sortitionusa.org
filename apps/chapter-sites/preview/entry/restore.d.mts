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
    GLOBAL_ADMIN_SUBDOMAIN?: string;
  },
): Promise<Request>;

export declare function previewRedirect(
  request: Request,
  env: {
    ROOT_DOMAIN?: string;
    PREVIEW_HOST_PREFIX?: string;
    PREVIEW_SHARED_SECRET?: string;
    GLOBAL_ADMIN_SUBDOMAIN?: string;
  },
): Response | null;
