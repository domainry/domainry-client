import { ipcService } from '@/services/IPCService';
import type { ImageSource } from './useImageUrl';

function inferMediaType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
  };
  return map[ext] ?? 'image/png';
}

function extFromMediaType(mediaType: string): string {
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
  };
  return map[mediaType] ?? 'png';
}

/**
 * Resolve image source to an ArrayBuffer for clipboard/save operations.
 */
async function resolveBuffer(source: ImageSource): Promise<ArrayBuffer | null> {
  if (source.url) {
    try {
      const response = await fetch(source.url);
      if (!response.ok) return null;
      return response.arrayBuffer();
    } catch {
      return null;
    }
  }
  if (source.base64) {
    const binary = atob(source.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
  if (source.path) {
    const raw = await ipcService.file.readFileBuffer(0, source.path);
    return new Uint8Array(raw).buffer;
  }
  return null;
}

function resolveSourceName(source: ImageSource): string | undefined {
  if (source.path) return source.path;
  if (!source.url) return undefined;
  try {
    return new URL(source.url).pathname;
  } catch {
    return undefined;
  }
}

function resolveImageExtension(sourceName: string | undefined, mediaType: string): string {
  const ext = sourceName?.split('.').pop()?.toLowerCase();
  return ext && ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)
    ? ext
    : extFromMediaType(mediaType);
}

function resolveDownloadFileName(
  sourceName: string | undefined,
  defaultName: string | undefined,
  ext: string,
): string {
  const fileName = sourceName?.split('/').pop();
  if (!fileName) return `${defaultName ?? 'image'}.${ext}`;
  return fileName.toLowerCase().endsWith(`.${ext}`) ? fileName : `${fileName}.${ext}`;
}

function triggerBrowserDownload(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Copy an image to the system clipboard.
 * Works in both Web and Desktop mode.
 */
export async function copyImage(source: ImageSource): Promise<void> {
  const buffer = await resolveBuffer(source);
  if (!buffer) return;
  const mimeType = source.mediaType || (source.path ? inferMediaType(source.path) : 'image/png');
  const blob = new Blob([buffer], { type: mimeType });
  await navigator.clipboard.write([new ClipboardItem({ [mimeType]: blob })]);
}

/**
 * Save an image to disk.
 * - Web mode: triggers browser download via anchor tag.
 * - Desktop mode: shows native Save dialog via IPC.
 */
export async function saveImage(source: ImageSource, defaultName?: string): Promise<void> {
  const mimeType = source.mediaType || (source.path ? inferMediaType(source.path) : 'image/png');
  const sourceName = resolveSourceName(source);
  const ext = resolveImageExtension(sourceName, mimeType);
  const fileName = resolveDownloadFileName(sourceName, defaultName, ext);

  const filterName = ext.toUpperCase() + ' Image';
  const result = await ipcService.client.showSaveDialog({
    defaultPath: fileName,
    filters: [{ name: filterName, extensions: [ext] }],
  });
  if (result.canceled || !result.filePath) return;

  if (source.base64) {
    await ipcService.file.saveBase64ToFile(result.filePath, source.base64);
  } else {
    const buffer = await resolveBuffer(source);
    if (!buffer) return;
    const base64 = btoa(
      new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), ''),
    );
    await ipcService.file.saveBase64ToFile(result.filePath, base64);
  }
}
