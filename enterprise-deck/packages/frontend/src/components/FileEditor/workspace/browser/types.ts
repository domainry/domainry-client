import type React from 'react';
import type { useAddToChatOptional } from '../../../AddToChat';

export type AddToChatHandle = NonNullable<ReturnType<typeof useAddToChatOptional>>;

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'file:']);

export const DEFAULT_BROWSER_TAB_TITLE = 'New Tab';

export function ensureProtocol(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'about:blank') return 'about:blank';
  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return 'about:blank';
    return trimmed;
  } catch {
    return `https://${trimmed}`;
  }
}

export interface ElementContext {
  tagName: string;
  id?: string;
  className?: string;
  selector: string;
  textContent: string;
  html: string;
  styles: Record<string, string>;
  rect: { x: number; y: number; width: number; height: number };
  attributes?: Record<string, string>;
  action?: 'addToChat' | 'run';
  userInput?: string;
  screenshot?: string;
}

export function formatContextForChat(ctx: ElementContext): string {
  const lines: string[] = [];
  lines.push(`**Selected Element:** \`<${ctx.tagName}>\``);
  lines.push(`**Selector:** \`${ctx.selector}\``);

  if (ctx.textContent) {
    const text =
      ctx.textContent.length > 100 ? `${ctx.textContent.substring(0, 100)}...` : ctx.textContent;
    lines.push(`**Text:** ${text}`);
  }

  if (Object.keys(ctx.styles).length > 0) {
    lines.push(`**Styles:**`);
    lines.push('```css');
    for (const [prop, val] of Object.entries(ctx.styles)) {
      lines.push(`  ${prop.replace(/([A-Z])/g, '-$1').toLowerCase()}: ${val};`);
    }
    lines.push('```');
  }

  lines.push(`**HTML:**`);
  lines.push('```html');
  lines.push(ctx.html.length > 500 ? `${ctx.html.substring(0, 500)}...` : ctx.html);
  lines.push('```');

  return lines.join('\n');
}

export interface TabState {
  title: string;
  favicon: string | null;
  currentUrl: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  /**
   * Web mode: true once the in-iframe Verdent inspector SDK has handshaked.
   * Electron mode: always true (CDP injection is on-demand, never gated by load).
   * Used to enable the element-select button per-tab.
   */
  inspectorReady?: boolean;
}

export interface BrowserTabViewHandle {
  getWebContentsId: () => number | undefined;
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  openDevTools: () => void;
  clearForPendingNavigation: () => void;
  loadUrl: (url: string) => void;
  startSelector: () => Promise<ElementContext | null>;
  cancelSelector: () => void;
  /** Execute a JS script string in the embedded page context and return the result. */
  executeScript?: (script: string) => Promise<unknown>;
}

export interface BrowserTabViewProps {
  initialUrl: string;
  isActive: boolean;
  addToChatRef: React.MutableRefObject<AddToChatHandle | null>;
  onStateChange: (patch: Partial<TabState>) => void;
  /**
   * Lightweight mobile preview surfaces can load the initial URL immediately
   * instead of starting from the blank-frame transition used by the browser pane.
   */
  completeLoadingOnIframeLoad?: boolean;
  /** Background used while the embedded iframe is blank or still loading. */
  iframeBackgroundColor?: string;
  /**
   * Project this tab belongs to. Forwarded to `BrowserBridge` (desktop only)
   * so agent tools can find the tab via `browser.listTabs(projectId)` /
   * `awaitTab(projectId, url)` after `open_in_browser`.
   */
  projectId?: number;
  /**
   * Manager session this tab belongs to. Forwarded to `BrowserBridge` so the
   * tab registry (and agent `listTabs` discovery) is isolated per manager
   * session under the same project. Undefined outside the manager window.
   */
  managerSessionId?: string;
}
