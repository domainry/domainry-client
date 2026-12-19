/**
 * Route auto-detection script injected into preview iframe/webview.
 *
 * Probes common frontend frameworks for route definitions,
 * falling back to scanning same-origin <a> links.
 * Sends discovered routes to the parent via postMessage.
 */

/** Message type sent from injected script to BrowserEditorPane. */
export const ROUTE_DETECT_MSG_TYPE = 'verdent-routes';

export interface RouteDetectMessage {
  type: typeof ROUTE_DETECT_MSG_TYPE;
  detectId: string;
  routes: Array<{ path: string; label: string }>;
}

/**
 * Returns the route-detection script as a string for injection via
 * `webview.executeJavaScript()` (Electron) or `eval()` (iframe).
 *
 * The script is a self-executing IIFE that posts a message back to
 * `window.parent` (iframe) and `window.opener` (fallback) with
 * `{ type: 'verdent-routes', routes: [...] }`.
 */
export function getRouteDetectorScript(detectId: string): string {
  return `(${routeDetectorIIFE.toString()})(${JSON.stringify(detectId)})`;
}

/* eslint-disable no-restricted-syntax */
/**
 * IIFE injected into preview page context.
 * Runs entirely in the target page — no access to host modules.
 */
function routeDetectorIIFE(detectId: string) {
  const MSG_TYPE = 'verdent-routes';
  const routes: Array<{ path: string; label: string }> = [];
  const seen = new Set<string>();

  function addRoute(path: string, label?: string) {
    // Normalize: strip trailing slash except root
    const normalized = path === '/' ? '/' : path.replace(/\/+$/, '');
    if (seen.has(normalized)) return;
    seen.add(normalized);
    routes.push({ path: normalized, label: label || '' });
  }

  // ---- 1. React Router v6+ (data router / Remix) ----
  try {
    const w = window as unknown as Record<string, unknown>;
    // React Router v6.4+ exposes __remixRouter on window when using createBrowserRouter
    const remixRouter = w.__remixRouter as { routes?: unknown[] } | undefined;
    if (remixRouter?.routes) {
      extractReactRouterRoutes(remixRouter.routes, '');
    }
  } catch { /* ignore */ }

  // ---- 2. React Router via __REACT_ROUTER_CONTEXT__ ----
  try {
    const w = window as unknown as Record<string, unknown>;
    const ctx = w.__REACT_ROUTER_CONTEXT__ as { router?: { routes?: unknown[] } } | undefined;
    if (ctx?.router?.routes) {
      extractReactRouterRoutes(ctx.router.routes, '');
    }
  } catch { /* ignore */ }

  // ---- 3. Vue Router ----
  try {
    const app = (document as unknown as Record<string, unknown>).__VUE_APP__ as {
      $router?: { getRoutes?: () => Array<{ path: string; name?: string }> };
    } | undefined;
    const vueRoutes = app?.$router?.getRoutes?.();
    if (vueRoutes) {
      for (const r of vueRoutes) {
        if (r.path && !r.path.includes(':') && !r.path.includes('*')) {
          addRoute(r.path, String(r.name || ''));
        }
      }
    }
  } catch { /* ignore */ }

  // ---- 4. Next.js ----
  try {
    const w = window as unknown as Record<string, unknown>;
    const nextData = w.__NEXT_DATA__ as { pages?: string[]; tree?: unknown } | undefined;
    if (nextData?.pages) {
      for (const p of nextData.pages) {
        if (!p.includes('[') && !p.includes('_')) {
          addRoute(p);
        }
      }
    }
  } catch { /* ignore */ }

  // ---- 5. Fallback: scan <a> links ----
  if (routes.length === 0) {
    try {
      const origin = window.location.origin;
      const anchors = document.querySelectorAll('a[href]');
      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i] as HTMLAnchorElement;
        try {
          const url = new URL(a.href, origin);
          // Same-origin only, skip assets / hashes
          if (url.origin !== origin) continue;
          const path = url.pathname;
          if (/\.\w{2,5}$/.test(path)) continue; // skip file extensions
          if (path === '#' || path === '') continue;
          const label = (a.textContent || '').trim().slice(0, 50);
          addRoute(path, label);
        } catch { /* ignore invalid href */ }
      }
    } catch { /* ignore */ }
  }

  // ---- Send results ----
  if (routes.length > 0) {
    // Sort: root first, then alphabetically
    routes.sort((a, b) => {
      if (a.path === '/') return -1;
      if (b.path === '/') return 1;
      return a.path.localeCompare(b.path);
    });
    const msg = { type: MSG_TYPE, detectId, routes };
    // iframe → parent, webview → no parent but we catch it via executeJavaScript return
    try { window.parent.postMessage(msg, '*'); } catch { /* ignore */ }
  }

  // Also return routes for executeJavaScript (Electron webview)
  return routes.length > 0 ? routes : null;

  // ---- Helper: recursively extract React Router route tree ----
  function extractReactRouterRoutes(routeList: unknown[], parentPath: string) {
    if (!Array.isArray(routeList)) return;
    for (const route of routeList) {
      if (!route || typeof route !== 'object') continue;
      const r = route as Record<string, unknown>;
      const segment = typeof r.path === 'string' ? r.path : '';
      // Skip dynamic/catch-all segments
      if (segment.includes(':') || segment.includes('*')) continue;
      const fullPath = segment.startsWith('/')
        ? segment
        : `${parentPath}/${segment}`.replace(/\/+/g, '/') || '/';
      // Only add leaf-ish routes (has index or element, or no children)
      const children = r.children as unknown[] | undefined;
      const hasElement = r.element != null || r.Component != null || r.lazy != null;
      if (hasElement || r.index === true || !children?.length) {
        addRoute(fullPath);
      }
      if (children?.length) {
        extractReactRouterRoutes(children, fullPath);
      }
    }
  }
}
