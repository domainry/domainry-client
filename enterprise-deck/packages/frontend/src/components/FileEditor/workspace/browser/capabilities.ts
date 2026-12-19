export interface BrowserCapabilities {
  /** Browser-engine-level history nav (back/forward). iframe in web mode can't drive cross-origin history. */
  history: boolean;
  /** Open DevTools for the embedded page. Only the electron `<webview>` exposes this. */
  devTools: boolean;
  /**
   * Element-inspect / Add-to-Chat selector.
   *
   * - Electron: always available (CDP-injected IIFE).
   * - Web: build-level on; per-tab availability is further gated by the
   *   `inspectorReady` flag on TabState (flipped after the in-iframe SDK
   *   announces itself via postMessage). When the gateway hasn't deployed
   *   the inspector script yet, handshake never completes and the button
   *   stays disabled per-tab — feature degrades silently.
   */
  elementSelector: boolean;
  /** Whether the embedded view reports navigation events (URL/title/favicon updates). */
  navEvents: boolean;
  /** Compact toolbar typography (12px). Desktop uses compact text; web uses larger 14px text. */
  compactToolbar: boolean;
}

export const desktopBrowserCapabilities: BrowserCapabilities = {
  history: true,
  devTools: true,
  elementSelector: true,
  navEvents: true,
  compactToolbar: true,
};

export const webBrowserCapabilities: BrowserCapabilities = {
  history: false,
  devTools: false,
  elementSelector: true,
  navEvents: false,
  compactToolbar: false,
};
