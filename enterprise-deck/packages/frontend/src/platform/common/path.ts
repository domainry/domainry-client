/**
 * 路径工具函数 - 复用 shared 层能力,统一前后端对路径的处理
 */
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  isAbsolutePath,
  isWindowsPath,
  joinPath,
  normalizeAbsolutePath,
  normalizePath,
  resolveFilePath,
  resolvePath,
  relativePath as sharedRelativePath,
  toPosixPath,
} from '@verdent/shared/utils';
import { URI } from './uri';

export {
  basename,
  dirname,
  extname,
  isAbsolute,
  isAbsolutePath,
  isWindowsPath,
  joinPath,
  normalizeAbsolutePath,
  normalizePath,
  resolveFilePath,
  resolvePath,
  toPosixPath,
};

export const relativePath = sharedRelativePath;

/**
 * 计算资源相对于指定根目录的路径
 */
export function getRelativePath(
  root: URI | string,
  resource: URI,
  options?: { caseSensitive?: boolean },
): string {
  const rootPathRaw = typeof root === 'string' ? root : root.fsPath;
  const resourcePathRaw = resource.fsPath;
  return sharedRelativePath(rootPathRaw, resourcePathRaw, options);
}
