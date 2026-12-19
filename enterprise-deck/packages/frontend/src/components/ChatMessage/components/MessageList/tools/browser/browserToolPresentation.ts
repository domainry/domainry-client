import { t } from '@lingui/core/macro';

export interface BrowserToolPresentation {
  detail?: string;
  label: string;
}

export interface BrowserPageContext {
  title?: string;
  url?: string;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function parseJsonRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'string') return asRecord(value);
  try {
    return asRecord(JSON.parse(value));
  } catch {
    return undefined;
  }
}

function truncate(value: string, maxLength = 60): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length <= maxLength ? trimmed : `${trimmed.slice(0, maxLength)}…`;
}

function formatUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  try {
    const url = new URL(value);
    const path = url.pathname === '/' ? '' : url.pathname;
    return `${url.hostname}${path}`;
  } catch {
    return undefined;
  }
}

function parseScreenshotPage(toolResult: unknown): { title?: string; url?: string } {
  if (typeof toolResult !== 'string') return {};
  const pageLine = toolResult.match(/^Page:\s*(.+?)\s+@\s+(\S+)\s*$/m);
  if (!pageLine) return {};

  let title: string | undefined;
  try {
    const parsedTitle = JSON.parse(pageLine[1] ?? '');
    if (typeof parsedTitle === 'string' && parsedTitle.trim()) title = truncate(parsedTitle);
  } catch {
    title = undefined;
  }

  return { title, url: formatUrl(pageLine[2]) };
}

function getInputAction(input: Record<string, unknown> | null | undefined): string {
  const firstAction = Array.isArray(input?.actions)
    ? asRecord(input.actions[0])
    : (input ?? undefined);
  return typeof firstAction?.action === 'string' ? firstAction.action : '';
}

function getMatchedText(result: Record<string, unknown> | undefined): string | undefined {
  if (typeof result?.matched_text === 'string' && result.matched_text.trim()) {
    return truncate(result.matched_text);
  }
  return undefined;
}

function getTabPageContext(
  value: unknown,
  tabId: number,
): BrowserPageContext | undefined {
  const tab = asRecord(value);
  if (tab?.tab_id !== tabId) return undefined;

  const title =
    typeof tab.title === 'string' && tab.title.trim() ? truncate(tab.title) : undefined;
  return {
    title,
    url: formatUrl(tab.url),
  };
}

export function getBrowserPageContext(
  messages: readonly unknown[],
  tabId: unknown,
): BrowserPageContext {
  if (typeof tabId !== 'number') return {};

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = asRecord(messages[index]);
    if (message?.type !== 'toolCall') continue;

    const result = parseJsonRecord(message.toolResult);
    const directTab = getTabPageContext(result?.tab, tabId);
    if (directTab) return directTab;

    const tabs = Array.isArray(result?.tabs) ? result.tabs : [];
    for (const tab of tabs) {
      const tabContext = getTabPageContext(tab, tabId);
      if (tabContext) return tabContext;
    }

    if (result?.tab_id === tabId) {
      const title =
        typeof result.title === 'string' && result.title.trim()
          ? truncate(result.title)
          : undefined;
      const url = formatUrl(result.url);
      if (title || url) return { title, url };
    }

    const messageInput = asRecord(message.toolInput);
    if (messageInput?.tab_id === tabId && typeof message.toolResult === 'string') {
      const screenshotPage = parseScreenshotPage(message.toolResult);
      if (screenshotPage.title || screenshotPage.url) return screenshotPage;
    }
  }

  return {};
}

function getEvalValue(result: Record<string, unknown> | undefined): unknown {
  return result?.value;
}

function getEvalResultTitle(result: Record<string, unknown> | undefined): string | undefined {
  const value = asRecord(getEvalValue(result));
  return typeof value?.title === 'string' && value.title.trim()
    ? truncate(value.title)
    : undefined;
}

function getEvalResultTarget(result: Record<string, unknown> | undefined): string | undefined {
  const value = asRecord(getEvalValue(result));
  for (const key of ['matched_text', 'clicked', 'target', 'label', 'text']) {
    const target = value?.[key];
    if (typeof target === 'string' && target.trim()) return truncate(target);
  }
  return undefined;
}

function getExpressionTarget(expression: string): string | undefined {
  const readableText =
    expression.match(
      /(?:includes|startsWith|endsWith)\(\s*(['"`])([^'"`]{1,80})\1\s*\)/,
    )?.[2] ??
    expression.match(
      /(?:textContent|innerText)[^=]{0,50}={2,3}\s*(['"`])([^'"`]{1,80})\1/,
    )?.[2];
  if (readableText) return truncate(readableText);

  const selector = expression.match(
    /querySelector(?:All)?\(\s*(['"`])(.+?)\1\s*\)/,
  )?.[2];
  if (!selector) return undefined;

  const labelledSelector = selector.match(
    /\[(?:aria-label|title|data-testid)=['"]([^'"]+)['"]\]/,
  )?.[1];
  return truncate(labelledSelector ?? selector);
}

function getBrowserEvalPresentation(
  input: Record<string, unknown> | null | undefined,
  result: Record<string, unknown> | undefined,
  pageContext: BrowserPageContext,
): BrowserToolPresentation {
  const expression = typeof input?.expression === 'string' ? input.expression : '';
  const pageTitle = pageContext.title ?? getEvalResultTitle(result);
  const target = getEvalResultTarget(result) ?? getExpressionTarget(expression);
  const isClick =
    /\.click\s*\(/.test(expression) ||
    /dispatchEvent\s*\(\s*new\s+(?:MouseEvent|Event)\s*\(\s*['"]click/.test(expression);

  if (isClick) {
    if (target && pageTitle) return { label: t`Clicked “${target}” on ${pageTitle}` };
    if (target) return { label: t`Clicked “${target}”` };
    if (pageTitle) return { label: t`Clicked a page element on ${pageTitle}` };
    return { label: t`Clicked a page element with a script` };
  }

  if (/\bdocument\.title\b/.test(expression)) {
    const value = getEvalValue(result);
    const title =
      typeof value === 'string' && value.trim() ? truncate(value) : pageTitle;
    return {
      label: title ? t`Read page title “${title}”` : t`Read page title`,
    };
  }

  if (/\b(?:innerText|textContent)\b/.test(expression)) {
    if (target && pageTitle) return { label: t`Read text from “${target}” on ${pageTitle}` };
    if (target) return { label: t`Read text from “${target}”` };
    if (pageTitle) return { label: t`Read page text on ${pageTitle}` };
    return { label: t`Read page text` };
  }

  if (target && pageTitle) return { label: t`Inspected “${target}” on ${pageTitle}` };
  if (target) return { label: t`Inspected “${target}”` };
  if (pageTitle) return { label: t`Inspected ${pageTitle} page content` };
  return { label: t`Inspected page content with a script` };
}

export function getBrowserToolPresentation(
  toolName: string,
  input: Record<string, unknown> | null | undefined,
  toolResult: unknown,
  pageContext: BrowserPageContext = {},
): BrowserToolPresentation {
  const result = parseJsonRecord(toolResult);

  switch (toolName) {
    case 'browser_open': {
      const tab = asRecord(result?.tab);
      const title =
        typeof tab?.title === 'string' && tab.title.trim() ? truncate(tab.title) : undefined;
      const url = formatUrl(tab?.url ?? input?.url);
      return {
        label: title ? t`Opened ${title}` : t`Opened browser page`,
        detail: url,
      };
    }

    case 'browser_list_tabs': {
      const tabs = Array.isArray(result?.tabs) ? result.tabs : [];
      return {
        label: t`Found ${tabs.length} browser tabs`,
        detail:
          tabs.length === 0
            ? t`No browser tabs were open.`
            : t`Found ${tabs.length} open browser tabs.`,
      };
    }

    case 'browser_observe': {
      const total =
        typeof result?.total === 'number'
          ? result.total
          : Array.isArray(result?.elements)
            ? result.elements.length
            : 0;
      return {
        label: pageContext.title
          ? t`Found ${total} interactive elements on ${pageContext.title}`
          : t`Found ${total} interactive elements`,
        detail: pageContext.title
          ? t`Found ${total} things you can interact with on ${pageContext.title}.`
          : t`Found ${total} things you can interact with on the page.`,
      };
    }

    case 'browser_screenshot': {
      const page = parseScreenshotPage(toolResult);
      return {
        label: page.title ? t`Captured ${page.title}` : t`Captured browser screenshot`,
        detail: page.title
          ? t`Captured the current ${page.title} page.`
          : t`Captured the current browser page.`,
      };
    }

    case 'browser_console': {
      const count = Array.isArray(result?.entries) ? result.entries.length : 0;
      return {
        label: pageContext.title
          ? t`Read ${count} console messages on ${pageContext.title}`
          : t`Read ${count} console messages`,
        detail: pageContext.title
          ? t`Checked the browser console on ${pageContext.title} and found ${count} messages.`
          : t`Checked the browser console and found ${count} messages.`,
      };
    }

    case 'browser_network': {
      const count = Array.isArray(result?.entries) ? result.entries.length : 0;
      return {
        label: pageContext.title
          ? t`Checked ${count} network requests on ${pageContext.title}`
          : t`Checked ${count} network requests`,
        detail: pageContext.title
          ? t`Checked ${count} network requests made by ${pageContext.title}.`
          : t`Checked ${count} network requests made by the page.`,
      };
    }

    case 'browser_eval':
      return getBrowserEvalPresentation(input, result, pageContext);

    case 'browser_input': {
      const action = getInputAction(input);
      const matchedText =
        action === 'click' || action === 'dblclick' ? getMatchedText(result) : undefined;
      if (matchedText) {
        return {
          label:
            action === 'dblclick'
              ? pageContext.title
                ? t`Double-clicked “${matchedText}” on ${pageContext.title}`
                : t`Double-clicked “${matchedText}”`
              : pageContext.title
                ? t`Clicked “${matchedText}” on ${pageContext.title}`
                : t`Clicked “${matchedText}”`,
        };
      }

      const actionLabels: Record<string, string> = {
        click: t`Clicked page element`,
        dblclick: t`Double-clicked page element`,
        mousemove: t`Moved pointer on page`,
        type: t`Typed on page`,
        press_key: t`Pressed a key`,
        scroll: t`Scrolled page`,
        drag: t`Dragged page element`,
      };
      const actionCount = Array.isArray(input?.actions) ? input.actions.length : 1;
      return {
        label:
          actionCount > 1
            ? t`Completed ${actionCount} browser actions`
            : (actionLabels[action] ?? t`Controlled browser`),
      };
    }

    default:
      return { label: t`Controlled browser` };
  }
}
