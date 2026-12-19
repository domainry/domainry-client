import type { PreviewRoute } from './previewRouteUtils';

const PREVIEW_HOST_SUFFIXES = [
  '.dev-preview.verdent.ai',
  '.fenji-preview.verdent.ai',
  '.preview.verdent.ai',
] as const;

export interface PreviewLocation {
  origin: string;
  url: string;
  urlPath: string;
}

export type PreviewUrlResult =
  | ({ status: 'running'; routes?: PreviewRoute[] } & PreviewLocation)
  | { status: 'starting' }
  | { status: 'missing'; error: string };

export type PreviewStatusResult =
  | Extract<PreviewUrlResult, { status: 'running' }>
  | ({ status: 'starting' } & Partial<PreviewLocation>)
  | ({ status: 'stopped'; error?: string } & Partial<PreviewLocation>)
  | Extract<PreviewUrlResult, { status: 'missing' }>;

export interface PreviewLifecycleClient {
  getPreviewStatus(): Promise<PreviewStatusResult>;
  wakePreview(): Promise<PreviewUrlResult>;
}

export function isVerdentPreviewUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.toLowerCase();
    return PREVIEW_HOST_SUFFIXES.some(suffix => hostname.endsWith(suffix));
  } catch {
    return false;
  }
}

export function isLocalPreviewUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.toLowerCase();
    return (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname === '0.0.0.0'
    );
  } catch {
    return false;
  }
}

export function extractPreviewUrlPath(url: string): string {
  const parsed = new URL(url);
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function resolvePreviewLocationFromStatus(
  result: PreviewStatusResult,
  requestedUrlPath?: string,
): PreviewLocation | null {
  if (
    result.status !== 'running' &&
    result.status !== 'starting' &&
    result.status !== 'stopped'
  ) {
    return null;
  }
  if (!result.origin || !result.urlPath) return null;

  const urlPath = requestedUrlPath ?? result.urlPath;
  return {
    origin: result.origin,
    url: new URL(urlPath, `${result.origin}/`).toString(),
    urlPath,
  };
}

export async function resolvePreviewLifecycle(
  client: PreviewLifecycleClient,
  requestedUrlPath?: string,
  onRecoveryStart?: (location: PreviewLocation | null) => void,
): Promise<PreviewUrlResult> {
  const statusResult = await client.getPreviewStatus();
  if (statusResult.status === 'stopped' || statusResult.status === 'starting') {
    onRecoveryStart?.(resolvePreviewLocationFromStatus(statusResult, requestedUrlPath));
    const wakeResult = await client.wakePreview();
    const wakeLocation = resolvePreviewLocationFromStatus(wakeResult, requestedUrlPath);
    return wakeResult.status === 'running' && wakeLocation
      ? { status: 'running', ...wakeLocation, routes: wakeResult.routes }
      : wakeResult;
  }
  const statusLocation = resolvePreviewLocationFromStatus(statusResult, requestedUrlPath);
  if (statusResult.status === 'running' && statusLocation) {
    return { status: 'running', ...statusLocation, routes: statusResult.routes };
  }
  return statusResult;
}
