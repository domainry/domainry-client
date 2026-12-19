import { ipcService } from '@/services/IPCService';
import { useEffect, useState } from 'react';

function getImageMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'ico') return 'image/x-icon';
  return 'image/png';
}

export function useImagePreviewUrl(filePath: string, enabled: boolean) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    // Cloud files are served via HTTP preview URL — skip IPC.
    if (!enabled) {
      setBlobUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let disposed = false;
    let objectUrl: string | null = null;

    const load = async () => {
      try {
        const buffer = await ipcService.file.readFileBuffer(0, filePath);
        if (disposed) return;
        objectUrl = URL.createObjectURL(
          new Blob([new Uint8Array(buffer)], { type: getImageMimeType(filePath) }),
        );
        setBlobUrl(prev => {
          if (prev) URL.revokeObjectURL(prev);
          return objectUrl;
        });
      } catch {
        if (!disposed) setBlobUrl(null);
      }
    };

    void load();

    return () => {
      disposed = true;
      setBlobUrl(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [enabled, filePath]);

  return blobUrl;
}
