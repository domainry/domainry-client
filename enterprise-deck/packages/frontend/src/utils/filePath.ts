import {
  isWindowsPath,
  joinPath,
  normalizePath,
  toPosixPath as baseToPosixPath,
} from '../platform/common/path';

export { baseToPosixPath as toPosixPath };

type PathOptions = {
  /**
   * 是否大小写敏感
   * - 未显式指定时会根据路径形态（是否 Windows 风格）进行推断
   * - 远程 Linux/容器在 Windows 客户端时，可以传入 true 来保持大小写敏感
   */
  caseSensitive?: boolean;
  /**
   * 是否强制使用 Windows 分隔符
   * - 未显式指定时会根据 base/segments 是否包含 Windows 风格来推断
   */
  preferWindowsSeparators?: boolean;
};

const WINDOWS_DRIVE_REGEX = /^[a-zA-Z]:[\\/]/;
const WINDOWS_DRIVE_NORMALIZED_REGEX = /^[a-zA-Z]:\//;
const UNC_PREFIX_REGEX = /^[/\\]{2}/;

/**
 * Convert POSIX forward slashes to Windows backslashes.
 * e.g. "C:/Users/test/file.txt" -> "C:\Users\test\file.txt"
 */
export const toWindowsPath = (value: string): string => value.replace(/\//g, '\\');

type ClipboardPathFormatOptions = {
  isWindowsPlatform: boolean;
  basePathHint?: string;
};

/**
 * Format copied path by path semantics instead of current platform only.
 * - Keep POSIX absolute path unchanged even on Windows (e.g. /home/...).
 * - Convert to backslashes only for Windows semantic paths or Windows-based relative paths.
 */
export const formatPathForClipboard = (
  value: string,
  options: ClipboardPathFormatOptions,
): string => {
  if (!options.isWindowsPlatform || !value) {
    return value;
  }

  if (isWindowsPath(value)) {
    return toWindowsPath(value);
  }

  // Treat single-leading-slash as POSIX absolute path.
  // UNC paths (e.g. //server/share) are Windows semantics and should be converted.
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }

  if (options.basePathHint && isWindowsPath(options.basePathHint)) {
    return toWindowsPath(value);
  }

  return value;
};

const looksLikeWindowsPath = (value?: string): boolean => {
  if (!value) {
    return false;
  }
  return (
    value.includes('\\') ||
    WINDOWS_DRIVE_REGEX.test(value) ||
    UNC_PREFIX_REGEX.test(value) ||
    isWindowsPath(value)
  );
};

const resolveCaseSensitivity = (value: string, options?: PathOptions): boolean => {
  if (options?.caseSensitive !== undefined) {
    return options.caseSensitive;
  }

  // Windows 风格路径默认大小写不敏感
  if (looksLikeWindowsPath(value)) {
    return false;
  }

  return true;
};

const shouldUseWindowsSeparators = (
  base: string,
  segments: string[],
  options?: PathOptions,
): boolean => {
  if (options?.preferWindowsSeparators !== undefined) {
    return options.preferWindowsSeparators;
  }

  if (looksLikeWindowsPath(base)) {
    return true;
  }

  for (const segment of segments) {
    if (!segment) continue;
    if (looksLikeWindowsPath(segment)) {
      return true;
    }
  }

  return false;
};

const isNormalizedAbsolute = (value: string): boolean => {
  if (!value) {
    return false;
  }
  return (
    value.startsWith('/') ||
    WINDOWS_DRIVE_NORMALIZED_REGEX.test(value) ||
    UNC_PREFIX_REGEX.test(value)
  );
};

export const isAbsolutePath = (value: string): boolean => {
  if (!value) {
    return false;
  }
  const normalized = normalizePath(value);
  return isNormalizedAbsolute(normalized);
};

export const normalizePathForComparison = (value: string, options?: PathOptions): string => {
  const normalized = normalizePath(value);
  const caseSensitive = resolveCaseSensitivity(normalized, options);
  return caseSensitive ? normalized : normalized.toLowerCase();
};

export const isSubPath = (candidate: string, base: string, options?: PathOptions): boolean => {
  const normalizedCandidate = normalizePathForComparison(candidate, options);
  const normalizedBase = normalizePathForComparison(base, options);

  return (
    normalizedCandidate === normalizedBase || normalizedCandidate.startsWith(`${normalizedBase}/`)
  );
};

export const joinPathSegments = (
  base: string,
  ...segments: Array<string | PathOptions>
): string => {
  let opts: PathOptions | undefined;
  let pathSegments: string[];

  if (segments.length > 0) {
    const tail = segments[segments.length - 1];
    if (tail && typeof tail === 'object') {
      const possibleOpts = tail as Partial<PathOptions>;
      if ('caseSensitive' in possibleOpts || 'preferWindowsSeparators' in possibleOpts) {
        opts = possibleOpts as PathOptions;
        pathSegments = segments.slice(0, -1) as string[];
      } else {
        pathSegments = segments as string[];
      }
    } else {
      pathSegments = segments as string[];
    }
  } else {
    pathSegments = segments as string[];
  }

  const normalizedBase = normalizePath(base);
  const normalizedSegments = pathSegments.map(normalizePath);

  const firstAbsoluteIndex = normalizedSegments.findIndex(segment => isNormalizedAbsolute(segment));

  const joinBase =
    firstAbsoluteIndex >= 0 ? normalizedSegments[firstAbsoluteIndex] : normalizedBase;
  const joinSegments =
    firstAbsoluteIndex >= 0 ? normalizedSegments.slice(firstAbsoluteIndex + 1) : normalizedSegments;

  // pathe.join 至少需要一个参数，这里确保传入 joinBase
  const joined = joinSegments.length > 0 ? joinPath(joinBase, ...joinSegments) : joinPath(joinBase);
  const normalized = normalizePath(joined);

  const baseForSeparators = joinBase || normalized;
  const useWindowsSeparators = shouldUseWindowsSeparators(baseForSeparators, joinSegments, opts);
  return useWindowsSeparators ? toWindowsPath(normalized) : normalized;
};

/**
 * Resolve a project-produced path reference within its owning workspace.
 *
 * Agent-visible paths may be workspace-relative with or without a leading
 * separator. An already workspace-scoped absolute path is preserved; every
 * other reference is resolved from the workspace root and must remain inside
 * that root.
 */
export const resolveWorkspacePathReference = (
  workspacePath: string,
  pathReference: string,
  options?: PathOptions,
): string | null => {
  const normalizedWorkspacePath = normalizePath(workspacePath);
  const normalizedReference = normalizePath(pathReference);
  if (!normalizedWorkspacePath || !normalizedReference) {
    return null;
  }

  if (isSubPath(normalizedReference, normalizedWorkspacePath, options)) {
    return normalizedReference;
  }

  const workspaceRelativeReference = normalizedReference.replace(/^[/\\]+/, '');
  const resolvedPath = options
    ? joinPathSegments(normalizedWorkspacePath, workspaceRelativeReference, options)
    : joinPathSegments(normalizedWorkspacePath, workspaceRelativeReference);
  return isSubPath(resolvedPath, normalizedWorkspacePath, options) ? resolvedPath : null;
};

export const getBasename = (value: string): string => {
  if (!value) {
    return '';
  }
  const normalized = normalizePath(value);
  if (!normalized) {
    return '';
  }
  const segments = normalized.split('/');
  return segments[segments.length - 1] ?? '';
};

export const ensureComparableUniqueOrder = (paths: string[], options?: PathOptions): string[] => {
  const seen = new Map<string, string>();

  for (const rawPath of paths) {
    const key = normalizePathForComparison(rawPath, options);
    if (!seen.has(key)) {
      seen.set(key, rawPath);
    }
  }

  return Array.from(seen.values());
};
