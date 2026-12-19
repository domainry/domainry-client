// Binary file detection utilities (matching VS Code's approach)

import { PRESENTATION_EXTENSIONS } from './presentation.js';

// Common binary file extensions for fast path detection
const BINARY_EXTENSIONS = new Set([
  // Images
  'png',
  'jpg',
  'jpeg',
  'gif',
  'bmp',
  'ico',
  'webp',
  'tiff',
  'tif',
  'psd',
  'heic',
  'heif',
  'avif',
  // Fonts
  'woff',
  'woff2',
  'ttf',
  'otf',
  'eot',
  // Archives
  'zip',
  'tar',
  'gz',
  'bz2',
  'xz',
  '7z',
  'rar',
  'tgz',
  // Audio/Video
  'mp3',
  'mp4',
  'wav',
  'ogg',
  'webm',
  'avi',
  'mov',
  'flv',
  'mkv',
  'flac',
  'aac',
  'm4a',
  'ogv',
  // Documents
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  ...PRESENTATION_EXTENSIONS,
  // Executables & Installers
  'exe',
  'dll',
  'so',
  'dylib',
  'bin',
  'dmg',
  'pkg',
  'msi',
  'deb',
  'rpm',
  'appimage',
  'apk',
  'ipa',
  // Compiled/Binary
  'wasm',
  'class',
  'pyc',
  'pyo',
  'o',
  'obj',
  'a',
  'lib',
  'node',
  // Database
  'db',
  'sqlite',
  'sqlite3',
  // Disk images
  'iso',
  'img',
]);

/**
 * Check if file is binary by extension (fast path)
 */
export function isBinaryExtension(filePath: string): boolean {
  const ext = filePath.split('.').pop()?.toLowerCase();
  return ext ? BINARY_EXTENSIONS.has(ext) : false;
}

/**
 * Check if content is binary by looking for null bytes in first 4100 bytes
 * This matches VS Code's detection approach
 */
export function isBinaryContent(content: string): boolean {
  const checkLength = Math.min(content.length, 4100);
  for (let i = 0; i < checkLength; i++) {
    if (content.charCodeAt(i) === 0) {
      return true;
    }
  }
  return false;
}

/**
 * Check if file is binary (by extension or content)
 */
export function isBinaryFile(filePath: string, ...contents: string[]): boolean {
  if (isBinaryExtension(filePath)) {
    return true;
  }
  return contents.some(content => isBinaryContent(content));
}
