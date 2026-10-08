/** Types for ./preview-cleanup.mjs, which is plain ESM so the workflows can
 * run it with node directly. */
export interface PreviewVersion {
  id: string;
  number: number;
  annotations?: Record<string, string>;
}

export declare function aliasOf(version: PreviewVersion): string | null;

export declare function latestVersion(versions: PreviewVersion[]): PreviewVersion | null;

export declare function isUnwanted(
  version: PreviewVersion,
  selection: { alias?: string; keep: string[] },
): boolean;

export declare function versionsToDelete(
  versions: PreviewVersion[],
  selection: { alias?: string; keep: string[] },
): PreviewVersion[];
