/**
 * 文件类型判断工具类
 * 用于拖拽功能中识别图片文件和文本/代码文件
 */

import type { UserMessageBlock } from '@verdent/shared';
import {
  PRESENTATION_EXTENSIONS,
  isPresentationPreviewFilePath,
} from '@verdent/shared/utils';

// 支持的文本/代码文件扩展名白名单
export const TEXT_EXTENSIONS = new Set([
  // JavaScript/TypeScript
  'js',
  'ts',
  'jsx',
  'tsx',
  'mjs',
  'cjs',
  // Python
  'py',
  // Java
  'java',
  // C/C++
  'cpp',
  'c',
  'h',
  'hpp',
  // C#
  'cs',
  // Web
  'css',
  'scss',
  'html',
  'vue',
  // Markup/Config
  'md',
  'markdown',
  'txt',
  'json',
  'xml',
  'yaml',
  'yml',
  'toml',
  'ini',
  'env',
  'drawio',
  // Shell/Scripts
  'sh',
  'bash',
  'bat',
  'ps1',
  // Mobile
  'swift',
  'kt',
  'dart',
  // Other Languages
  'go',
  'rs',
  'php',
  'rb',
  'sql',
  'csv',
  // Other
  'pdf',
  'log',
]);

// 支持的文本类 MIME 类型（精确白名单）
const TEXT_MIME_TYPES = new Set([
  // text/* 类型
  'text/plain',
  'text/html',
  'text/css',
  'text/javascript',
  'text/markdown',
  'text/x-markdown',
  'text/csv',
  'text/x-python',
  'text/x-java-source',
  'text/x-c',
  'text/x-cpp',
  'text/x-shellscript',
  'text/xml',
  // application/* 类型
  'application/json',
  'application/xml',
  'application/javascript',
  'application/x-sh',
  'application/yaml',
  'application/x-yaml',
  'application/toml',
]);

/**
 * 判断文件是否为图片类型
 * 优先通过 MIME 类型判断
 */
export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/');
}

/**
 * 异步判断文件是否为图片类型
 * 当系统没有提供 MIME 类型时，读取文件头通过 magic bytes 判断
 */
export async function detectImageFile(file: File): Promise<boolean> {
  if (isImageFile(file)) {
    return true;
  }
  if (file.type) {
    return false;
  }

  const signature = new Uint8Array(await readFileSlice(file, 12));
  return detectImageSignature(signature);
}

function readFileSlice(file: File, length: number): Promise<ArrayBuffer> {
  const blob = file.slice(0, length);
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file signature'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file signature'));
    reader.readAsArrayBuffer(blob);
  });
}

export function detectImageSignature(signature: Uint8Array): boolean {
  if (signature.length < 4) {
    return false;
  }

  if (signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff) {
    return true;
  }
  if (
    signature[0] === 0x89 &&
    signature[1] === 0x50 &&
    signature[2] === 0x4e &&
    signature[3] === 0x47
  ) {
    return true;
  }
  if (
    signature[0] === 0x47 &&
    signature[1] === 0x49 &&
    signature[2] === 0x46 &&
    signature[3] === 0x38
  ) {
    return true;
  }
  if (
    signature[0] === 0x52 &&
    signature[1] === 0x49 &&
    signature[2] === 0x46 &&
    signature[3] === 0x46 &&
    signature.length >= 12 &&
    signature[8] === 0x57 &&
    signature[9] === 0x45 &&
    signature[10] === 0x42 &&
    signature[11] === 0x50
  ) {
    return true;
  }

  return false;
}

/**
 * 判断文件是否为文本/代码文件
 * 优先按扩展名判断，其次按 MIME 类型判断
 */
export function isTextFile(file: File): boolean {
  // 首先尝试通过扩展名判断
  const fileName = file.name.toLowerCase();
  const extension = getFileExtension(fileName);

  if (extension && TEXT_EXTENSIONS.has(extension)) {
    return true;
  }

  // 其次通过 MIME 类型判断
  if (file.type.startsWith('text/')) {
    return true;
  }

  return TEXT_MIME_TYPES.has(file.type);
}

/**
 * 获取文件扩展名（不包含点号）
 */
function getFileExtension(fileName: string): string | null {
  const lastDotIndex = fileName.lastIndexOf('.');
  if (lastDotIndex === -1 || lastDotIndex === fileName.length - 1) {
    return null;
  }
  return fileName.substring(lastDotIndex + 1);
}

// 支持的图片扩展名
export const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico']);

// 支持的视频扩展名
export const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'ogv', 'mov', 'avi', 'mkv']);

// 支持的音频扩展名
export const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a']);

// 支持的 Office 文档扩展名
export const OFFICE_EXTENSIONS = new Set([
  'docx',
  'xls',
  'xlsx',
  'xlsm',
  ...PRESENTATION_EXTENSIONS,
]);

// 已知的二进制文件扩展名（不应在文本编辑器中打开）
export const BINARY_EXTENSIONS = new Set([
  // 安装包/可执行文件
  'dmg',
  'pkg',
  'exe',
  'msi',
  'deb',
  'rpm',
  'appimage',
  'app',
  'apk',
  'ipa',
  // 压缩包
  'zip',
  'tar',
  'gz',
  'bz2',
  'xz',
  '7z',
  'rar',
  'tgz',
  // 编译产物
  'o',
  'obj',
  'a',
  'lib',
  'dll',
  'so',
  'dylib',
  'class',
  'pyc',
  'pyo',
  'wasm',
  // 字体
  'ttf',
  'otf',
  'woff',
  'woff2',
  'eot',
  // 数据库
  'db',
  'sqlite',
  'sqlite3',
  // 其他二进制
  'bin',
  'dat',
  'iso',
  'img',
  // Office 格式（二进制，不适合 diff）
  'doc',
  'docx',
  'xls',
  'xlsx',
  ...PRESENTATION_EXTENSIONS,
]);

/**
 * 根据文件路径判断是否为图片文件
 */
export function isImageFilePath(filePath: string): boolean {
  const extension = getFileExtension(filePath.toLowerCase());
  return extension ? IMAGE_EXTENSIONS.has(extension) : false;
}

export function hasImageContent(blocks: UserMessageBlock[]): boolean {
  if (!blocks?.length) return false;
  return blocks.some(block =>
    block.content.some(
      item =>
        item.type === 'img' ||
        (item.type === 'mention' &&
          item.subtype === 'fs' &&
          !item.isDirectory &&
          typeof item.path === 'string' &&
          isImageFilePath(item.path)),
    ),
  );
}

/**
 * 根据文件路径判断是否为视频文件
 */
export function isVideoFilePath(filePath: string): boolean {
  const extension = getFileExtension(filePath.toLowerCase());
  return extension ? VIDEO_EXTENSIONS.has(extension) : false;
}

/**
 * 根据文件路径判断是否为音频文件
 */
export function isAudioFilePath(filePath: string): boolean {
  const extension = getFileExtension(filePath.toLowerCase());
  return extension ? AUDIO_EXTENSIONS.has(extension) : false;
}

/**
 * 根据文件路径判断是否为 docx 文件
 */
export function isDocxFilePath(filePath: string): boolean {
  return filePath.toLowerCase().endsWith('.docx');
}

/**
 * 根据文件路径判断是否为 Excel 工作簿
 */
export function isXlsxFilePath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.xlsm');
}

/**
 * 根据文件路径判断是否为 csv 文件
 */
export function isCsvFilePath(filePath: string): boolean {
  return filePath.toLowerCase().endsWith('.csv');
}

/**
 * 需要用系统应用打开的二进制文件扩展名（非可执行文件）
 */
const SYSTEM_OPENABLE_EXTENSIONS = new Set([
  // Old Office formats
  'doc',
  // Archives (open with archive manager, not execute)
  'zip',
  'tar',
  'gz',
  'bz2',
  'xz',
  '7z',
  'rar',
  'tgz',
  // Disk images (mount, not execute)
  'dmg',
  'iso',
  'img',
  // Fonts (preview in font viewer)
  'ttf',
  'otf',
  'woff',
  'woff2',
]);

/**
 * 判断文件是否应该用系统默认应用打开（不支持应用内预览的二进制文件）
 */
export function isSystemOpenableFilePath(filePath: string): boolean {
  const extension = getFileExtension(filePath.toLowerCase());
  return extension ? SYSTEM_OPENABLE_EXTENSIONS.has(extension) : false;
}

export { isPresentationPreviewFilePath };

/**
 * 根据文件路径判断是否为二进制文件（不应在编辑器中显示）
 */
export function isBinaryFilePath(filePath: string): boolean {
  const extension = getFileExtension(filePath.toLowerCase());
  return extension ? BINARY_EXTENSIONS.has(extension) : false;
}

/**
 * 根据扩展名获取图片 MIME 类型
 */
export function getImageMimeType(extension: string): string {
  const mimeMap: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    bmp: 'image/bmp',
    ico: 'image/x-icon',
  };
  return mimeMap[extension.toLowerCase()] || 'application/octet-stream';
}

/**
 * 将文件路径转换为 POSIX 格式（统一使用正斜杠）
 * 用于路径标准化和去重
 */
export { getBasename, toPosixPath as toPosix } from './filePath';
