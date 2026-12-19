export const DEFAULT_BREADCRUMB_THRESHOLD = 5;
export const DEFAULT_BREADCRUMB_LEADING_COUNT = 2;
export const DEFAULT_BREADCRUMB_TRAILING_COUNT = 2;
export const BREADCRUMB_ELLIPSIS_TOKEN = '…';

export interface CollapseBreadcrumbOptions {
  threshold?: number;
  leadingCount?: number;
  trailingCount?: number;
  ellipsisToken?: string;
}

export const collapseBreadcrumbSegments = (
  segments: readonly string[],
  {
    threshold = DEFAULT_BREADCRUMB_THRESHOLD,
    leadingCount = DEFAULT_BREADCRUMB_LEADING_COUNT,
    trailingCount = DEFAULT_BREADCRUMB_TRAILING_COUNT,
    ellipsisToken = BREADCRUMB_ELLIPSIS_TOKEN,
  }: CollapseBreadcrumbOptions = {},
): string[] => {
  if (!Array.isArray(segments) || segments.length === 0) {
    return [];
  }

  if (segments.length <= threshold) {
    return [...segments];
  }

  const safeLeading = Math.max(0, leadingCount);
  const safeTrailing = Math.max(0, trailingCount);

  if (safeLeading + safeTrailing >= segments.length) {
    return [...segments];
  }

  const leading = segments.slice(0, safeLeading);
  const trailing = segments.slice(segments.length - safeTrailing);

  return [...leading, ellipsisToken, ...trailing];
};
