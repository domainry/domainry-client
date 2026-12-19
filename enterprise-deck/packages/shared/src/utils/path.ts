import {
  basename as patheBasename,
  dirname as patheDirname,
  extname as patheExtname,
  isAbsolute as patheIsAbsolute,
  join as patheJoin,
  normalize as patheNormalize,
  relative as patheRelative,
  resolve as patheResolve,
} from 'pathe';

const WINDOWS_DRIVE_REGEX = /^[a-zA-Z]:/;
const WINDOWS_DRIVE_ROOT_REGEX = /^[a-zA-Z]:\/$/;
const UNC_PREFIX_REGEX = /^[/\\]{2}/;
const UNC_ROOT_REGEX = /^\/\/[^/]+\/[^/]+$/;

const ensurePosix = (value: string): string => value.replace(/\\/g, '/');

const sanitizeNormalized = (value: string): string => {
  if (value === '.' || value === './') {
    return '';
  }
  return value;
};

const normalizeDriveLetter = (value: string): string => {
  if (WINDOWS_DRIVE_REGEX.test(value)) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  return value;
};

const stripTrailingSlash = (value: string): string => {
  if (!value) {
    return value;
  }

  if (value === '/' || WINDOWS_DRIVE_ROOT_REGEX.test(value) || UNC_ROOT_REGEX.test(value)) {
    return value;
  }

  return value.endsWith('/') ? value.replace(/\/+$/, '') : value;
};

const toComparisonKey = (value: string, caseSensitive: boolean): string =>
  caseSensitive ? value : value.toLowerCase();

const ensureTrailingSlash = (value: string): string => (value.endsWith('/') ? value : `${value}/`);

/**
 * 判断路径文本是否符合 Windows 语义（驱动器或 UNC）
 */
export const isWindowsPath = (value: string): boolean => {
  if (!value) {
    return false;
  }
  return WINDOWS_DRIVE_REGEX.test(value) || UNC_PREFIX_REGEX.test(value);
};

/**
 * 归一化路径，默认输出 POSIX 表达，去除多余 "." 段
 */
export const normalizePath = (value: string): string => {
  if (!value) {
    return '';
  }
  const normalized = ensurePosix(patheNormalize(value));
  return sanitizeNormalized(normalized);
};

/**
 * 将输入统一转换为 POSIX 表达
 */
export const toPosixPath = (value: string): string => normalizePath(value);

/**
 * 判断路径是否为绝对路径（支持 POSIX 和 Windows）
 */
export const isAbsolutePath = (value: string): boolean => {
  if (!value) return false;
  const normalized = ensurePosix(value);
  return patheIsAbsolute(normalized) || WINDOWS_DRIVE_REGEX.test(normalized);
};

/**
 * 解析完整文件路径：若 filePath 为绝对路径则直接返回，否则拼接 workingDir
 */
export const resolveFilePath = (workingDir: string, filePath: string): string => {
  if (isAbsolutePath(filePath)) {
    return normalizePath(filePath);
  }
  return joinPath(workingDir, filePath);
};

/**
 * 将路径标准化为绝对、稳定的 POSIX 表达，用于跨进程/缓存键等场景
 */
export const normalizeAbsolutePath = (value: string): string => {
  if (!value) {
    return '';
  }

  const resolved = patheIsAbsolute(value) ? value : patheResolve(value);
  const normalized = ensurePosix(patheNormalize(resolved));
  const driveNormalized = normalizeDriveLetter(normalized);
  return stripTrailingSlash(driveNormalized);
};

/**
 * 连接多个路径片段，输出 POSIX 结果
 */
export const joinPath = (...segments: string[]): string => normalizePath(patheJoin(...segments));

/**
 * Check if a path is absolute (works for both Unix and Windows paths)
 */
export const isAbsolute = (value: string): boolean => patheIsAbsolute(value);

/**
 * 解析出绝对路径（POSIX）
 */
export const resolvePath = (...segments: string[]): string =>
  normalizeAbsolutePath(patheResolve(...segments));

/**
 * 计算相对路径，若不在 from 目录内则返回目标的归一化绝对路径
 */
export const relativePath = (
  from: string,
  to: string,
  options?: { caseSensitive?: boolean },
): string => {
  const normalizedFrom = normalizePath(from);
  const normalizedTo = normalizePath(to);

  if (!normalizedFrom) {
    return normalizedTo;
  }

  const caseSensitive = options?.caseSensitive ?? !isWindowsPath(normalizedFrom);
  const fromKey = toComparisonKey(normalizedFrom, caseSensitive);
  const toKey = toComparisonKey(normalizedTo, caseSensitive);

  if (fromKey === toKey) {
    return '';
  }

  const fromKeyWithSlash = ensureTrailingSlash(fromKey);
  if (!toKey.startsWith(fromKeyWithSlash)) {
    return normalizedTo;
  }

  const relativeCandidate = sanitizeNormalized(
    ensurePosix(patheRelative(normalizedFrom, normalizedTo)),
  );
  if (!relativeCandidate || relativeCandidate.startsWith('..')) {
    return normalizedTo;
  }

  return relativeCandidate;
};

/**
 * 提取路径的基础文件名（含扩展名）
 */
export const basename = (value: string, ext?: string): string => {
  if (!value) {
    return '';
  }
  return patheBasename(ensurePosix(value), ext);
};

/**
 * 提取路径的目录部分
 */
export const dirname = (value: string): string => {
  if (!value) {
    return '';
  }
  const dir = patheDirname(ensurePosix(value));
  return sanitizeNormalized(dir);
};

/**
 * 提取路径的扩展名（含点号）
 */
export const extname = (value: string): string => {
  if (!value) {
    return '';
  }
  return patheExtname(ensurePosix(value));
};
