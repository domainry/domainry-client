import type { BrowserRoute } from './types';

export type PreviewRoute = BrowserRoute;

export function getEffectivePreviewRoutes(
  routes: PreviewRoute[] | undefined,
  currentPathname: string,
): PreviewRoute[] {
  return routes && routes.length > 0 ? routes : [{ path: currentPathname, label: '' }];
}

export function formatPreviewRouteLabel(route: PreviewRoute): string {
  return route.label ? `${route.path} ${route.label}` : route.path;
}

export function resolvePreviewPathname(url: string | undefined | null): string {
  if (!url) return '/';
  try {
    return new URL(url).pathname || '/';
  } catch {
    return '/';
  }
}

export function resolvePreviewRouteUrl(
  currentUrl: string | undefined | null,
  routePath: string,
): string | null {
  const path = routePath.trim();
  if (!path || !currentUrl) return null;
  try {
    const baseUrl = new URL(currentUrl);
    const targetUrl = new URL(path, baseUrl.origin);
    if (targetUrl.origin !== baseUrl.origin) return null;
    return targetUrl.toString();
  } catch {
    return null;
  }
}
