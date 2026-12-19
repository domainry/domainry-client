import { ipcService } from '@/services/IPCService';
import { useEffect, useMemo, useState } from 'react';

export interface ImageSource {
  /** Local file path. */
  path?: string;
  /** Direct HTTP(S) URL, such as a CDN asset. */
  url?: string;
  /** Base64 encoded image data. */
  base64?: string;
  /** MIME type (e.g. 'image/png'). Falls back to inferring from path extension. */
  mediaType?: string;
}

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

/**
 * Resolves an ImageSource to a renderable URL.
 *
 * Handles four scenarios transparently:
 * 1. direct HTTP(S) URL → returned as-is
 * 2. base64 data → data URL
 * 3. file path + Web/Cloud mode → HTTP preview URL (server proxy)
 * 4. file path + Desktop local mode → IPC file read → Blob URL (auto-revoked on unmount)
 */
export function useImageUrl(source: ImageSource | undefined): string | null {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const dataUrl = useMemo(() => {
    if (!source?.base64) return undefined;
    const mime = source.mediaType || 'image/png';
    return `data:${mime};base64,${source.base64}`;
  }, [source?.base64, source?.mediaType]);

  useEffect(() => {
    // direct URL, base64, or web/cloud mode — no IPC needed
    if (source?.url || dataUrl || !source?.path) {
      setBlobUrl(null);
      return;
    }

    let disposed = false;
    let url: string | null = null;

    const load = async () => {
      try {
        const buffer = await ipcService.file.readFileBuffer(0, source.path!);
        if (disposed) return;
        const mime = source.mediaType || inferMediaType(source.path!);
        const blob = new Blob([new Uint8Array(buffer)], { type: mime });
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
      } catch {
        if (!disposed) setBlobUrl(null);
      }
    };

    void load();

    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source?.path, source?.url, source?.mediaType, dataUrl]);

  // Priority: direct URL > dataUrl > webUrl > blobUrl (IPC loaded)
  return source?.url ?? dataUrl ?? blobUrl;
}

/**
 * Batch version — resolves multiple ImageSources to renderable URLs.
 * Each URL is independently managed with proper cleanup.
 */
export function useImageUrls(sources: ImageSource[]): (string | null)[] {
  const [blobUrls, setBlobUrls] = useState<(string | null)[]>([]);

  const dataUrls = useMemo(
    () =>
      sources.map(s => {
        if (!s.base64) return undefined;
        return `data:${s.mediaType || 'image/png'};base64,${s.base64}`;
      }),
    [sources],
  );

  useEffect(() => {
    const needsIpc: number[] = [];
    for (let i = 0; i < sources.length; i++) {
      if (!sources[i].url && !dataUrls[i] && sources[i].path) {
        needsIpc.push(i);
      }
    }

    if (needsIpc.length === 0) {
      setBlobUrls([]);
      return;
    }

    let disposed = false;
    const urls: (string | null)[] = new Array(sources.length).fill(null);

    const loadAll = async () => {
      for (const i of needsIpc) {
        if (disposed) return;
        const s = sources[i];
        try {
          const buffer = await ipcService.file.readFileBuffer(0, s.path!);
          if (disposed) return;
          const mime = s.mediaType || inferMediaType(s.path!);
          const blob = new Blob([new Uint8Array(buffer)], { type: mime });
          urls[i] = URL.createObjectURL(blob);
        } catch {
          urls[i] = null;
        }
      }
      if (!disposed) setBlobUrls([...urls]);
    };

    void loadAll();

    return () => {
      disposed = true;
      for (const url of urls) {
        if (url) URL.revokeObjectURL(url);
      }
    };
  }, [sources, dataUrls]);

  // Merge: direct URL > dataUrl > webUrl > blobUrl per index
  return sources.map((source, i) => source.url ?? dataUrls[i] ?? blobUrls[i] ?? null);
}
