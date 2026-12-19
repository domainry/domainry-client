export interface TaskSummary {
  status?: string;
  what?: string;
  decisions?: string[];
  files?: string[];
  testing?: string | null;
  evidence?: string[];
  questions?: string[] | null;
  artifacts?: {
    Websites?: string[];
    Documents?: string[];
    Data?: string[];
    Images?: string[];
    Files?: string[];
  };
  image_path?: string[];
}

const SUMMARY_JSON_RE = /```json\s*(\{[\s\S]*\})\s*```/;

/**
 * Parse the task summary JSON from a notification's [Task Response] block.
 * Looks for a fenced ```json {...} ``` block (typically inside <summary> tags).
 */
export function parseTaskSummary(text: string): TaskSummary | null {
  const match = text.match(SUMMARY_JSON_RE);
  if (!match) return null;
  try {
    return JSON.parse(match[1]) as TaskSummary;
  } catch {
    return null;
  }
}

/**
 * Extract image paths from a notification text's task summary.
 * Returns non-empty array of absolute paths if images exist, otherwise null.
 * Non-absolute entries are silently dropped — a relative path cannot be
 * resolved in the renderer and would cause a broken image preview.
 */
export function extractNotificationImagePaths(text: string): string[] | null {
  const summary = parseTaskSummary(text);
  if (!summary) return null;
  return collectAbsoluteImagePaths(summary);
}

function collectAbsoluteImagePaths(summary: TaskSummary): string[] | null {
  const legacyImagePaths = Array.isArray(summary.image_path) ? summary.image_path : [];
  const artifactImagePaths = Array.isArray(summary.artifacts?.Images)
    ? summary.artifacts.Images
    : [];
  const paths = [...legacyImagePaths, ...artifactImagePaths].filter(
    (p): p is string =>
      typeof p === 'string' && p.length > 0 && (p.startsWith('/') || /^[a-zA-Z]:[/\\]/.test(p)),
  );
  const uniquePaths = Array.from(new Set(paths));
  return uniquePaths.length > 0 ? uniquePaths : null;
}
