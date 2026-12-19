/**
 * Per-scope browser state, persisted to localStorage so a page refresh
 * restores the user's tabs / URLs / titles / favicons.
 *
 * The scope key isolates tabs per project, and -- inside the manager window --
 * additionally per manager session, so that multiple managers under the same
 * project never share their embedded browser tabs. Build keys via
 * `makeBrowserScopeKey`.
 *
 * Note: since each panel switch unmounts/remounts the webview, actual
 * navigation history and in-page state are not preserved — only the set of
 * tabs and their last-known URL/title/favicon.
 */

import {
  DEFAULT_VIEWPORT,
  type DeviceViewport,
  isDeviceViewport,
} from '../../components/FileEditor/workspace/browser/viewport';
import type { ProjectSourceKind } from '../../models/projectSource';

export type BrowserAddressBarMode = 'url-input' | 'route-switcher';

export interface PersistedBrowserTab {
  id: string;
  resourceKey?: string;
  url: string;
  title: string;
  favicon: string | null;
  addressBarMode?: BrowserAddressBarMode;
  kind?: 'page' | 'history';
}

export interface BrowserHistoryEntry {
  url: string;
  title: string;
  favicon: string | null;
  visitedAt: number;
  visitId?: string;
}

export interface PersistedBrowserState {
  tabs: PersistedBrowserTab[];
  activeTabId: string;
}

const STORAGE_KEY = 'verdent.browser.state';
const HISTORY_STORAGE_KEY = 'verdent.browser.history';
const GLOBAL_HISTORY_KEY = 'global';
const MAX_URL_LENGTH = 4096;
const MAX_FAVICON_LENGTH = 4096;
const MAX_TABS_PER_PROJECT = 50;
export const MAX_BROWSER_HISTORY_ENTRIES = 20;

const SCOPE_SEPARATOR = '::';

/**
 * Build the isolation key for browser state.
 * - Without a manager session: keyed purely by project id (regular workbench).
 * - With a manager session: `${projectId}::${managerSessionId}` so each manager
 *   in the manager window gets an independent set of tabs.
 */
export function makeBrowserScopeKey(
  projectId: number,
  managerSessionId?: string,
  projectSource?: ProjectSourceKind,
): string {
  const projectKey = projectSource ? `${projectSource}:project:${projectId}` : `${projectId}`;
  return managerSessionId ? `${projectKey}${SCOPE_SEPARATOR}${managerSessionId}` : projectKey;
}

interface ParsedBrowserScope {
  projectId: number;
  projectSource: ProjectSourceKind;
}

function parseBrowserScope(scopeKey: string): ParsedBrowserScope | null {
  const projectKey = scopeKey.split(SCOPE_SEPARATOR)[0];
  const qualifiedMatch = /^(local|cloud):project:(\d+)$/.exec(projectKey);
  const projectSource = qualifiedMatch?.[1];
  const rawProjectId = qualifiedMatch?.[2] ?? projectKey;
  const projectId = Number(rawProjectId);
  if (
    !Number.isFinite(projectId) ||
    projectId <= 0 ||
    (projectSource && projectSource !== 'local')
  ) {
    return null;
  }
  return {
    projectId,
    projectSource: 'local',
  };
}

function isValidScopeKey(scopeKey: string): boolean {
  return Boolean(scopeKey && parseBrowserScope(scopeKey));
}

function legacyLocalScopeKey(scopeKey: string): string | undefined {
  const [projectKey, managerSessionId] = scopeKey.split(SCOPE_SEPARATOR);
  const match = /^local:project:(\d+)$/.exec(projectKey);
  if (!match?.[1]) return undefined;
  return managerSessionId ? `${match[1]}${SCOPE_SEPARATOR}${managerSessionId}` : match[1];
}

interface DumpEntry {
  tabs: PersistedBrowserTab[];
  activeTabId: string;
  lastNonce?: number;
  viewport?: DeviceViewport;
}
type Dump = Record<string, DumpEntry>;

function sanitizeTab(tab: PersistedBrowserTab): PersistedBrowserTab {
  const url = tab.url.length > MAX_URL_LENGTH ? tab.url.slice(0, MAX_URL_LENGTH) : tab.url;
  let favicon = tab.favicon;
  if (favicon && favicon.startsWith('data:') && favicon.length > MAX_FAVICON_LENGTH) {
    favicon = null;
  }
  const addressBarMode =
    tab.addressBarMode === 'url-input' || tab.addressBarMode === 'route-switcher'
      ? tab.addressBarMode
      : undefined;
  const kind = tab.kind === 'history' ? 'history' : undefined;
  const resourceKey = typeof tab.resourceKey === 'string' && tab.resourceKey.length <= MAX_URL_LENGTH
    ? tab.resourceKey : undefined;
  return { id: tab.id, resourceKey, url, title: tab.title, favicon, addressBarMode, kind };
}

function sanitizeForStorage(state: PersistedBrowserState): PersistedBrowserState {
  const tabs = state.tabs.slice(0, MAX_TABS_PER_PROJECT).map(sanitizeTab);
  const activeTabId = tabs.some(t => t.id === state.activeTabId)
    ? state.activeTabId
    : (tabs[0]?.id ?? '');
  return { tabs, activeTabId };
}

interface LoadedDump {
  states: Map<string, PersistedBrowserState>;
  nonces: Map<string, number>;
  viewports: Map<string, DeviceViewport>;
}

function loadAllFromStorage(): LoadedDump {
  const states = new Map<string, PersistedBrowserState>();
  const nonces = new Map<string, number>();
  const viewports = new Map<string, DeviceViewport>();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { states, nonces, viewports };
    const parsed = JSON.parse(raw) as Dump;
    if (!parsed || typeof parsed !== 'object') return { states, nonces, viewports };
    for (const [key, value] of Object.entries(parsed)) {
      if (!isValidScopeKey(key)) continue;
      if (!value || !Array.isArray(value.tabs)) continue;
      states.set(key, {
        tabs: value.tabs,
        activeTabId: typeof value.activeTabId === 'string' ? value.activeTabId : '',
      });
      if (typeof value.lastNonce === 'number') nonces.set(key, value.lastNonce);
      if (isDeviceViewport(value.viewport)) viewports.set(key, value.viewport);
    }
  } catch {
    // corrupted JSON / private mode → fall back to empty maps
  }
  return { states, nonces, viewports };
}

function saveAllToStorage(
  states: Map<string, PersistedBrowserState>,
  nonces: Map<string, number>,
  viewports: Map<string, DeviceViewport>,
): void {
  try {
    const dump: Dump = {};
    const scopeKeys = new Set<string>([
      ...states.keys(),
      ...nonces.keys(),
      ...viewports.keys(),
    ]);
    for (const scopeKey of scopeKeys) {
      const state = states.get(scopeKey);
      const sanitized = state
        ? sanitizeForStorage(state)
        : { tabs: [] as PersistedBrowserTab[], activeTabId: '' };
      const entry: DumpEntry = { tabs: sanitized.tabs, activeTabId: sanitized.activeTabId };
      const nonce = nonces.get(scopeKey);
      if (typeof nonce === 'number') entry.lastNonce = nonce;
      const viewport = viewports.get(scopeKey);
      if (viewport && viewport !== DEFAULT_VIEWPORT) entry.viewport = viewport;
      dump[scopeKey] = entry;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dump));
  } catch {
    // ignore quota / private mode
  }
}

// One-time wipe: previous versions did not isolate tabs per project, causing
// tabs from different projects to leak into a single bucket. Clear once.
try {
  if (!localStorage.getItem('verdent.browser.state.migrated')) {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem('verdent.browser.state.migrated', '1');
  }
} catch {
  // ignore
}

const loaded = loadAllFromStorage();
const store = loaded.states;
// Last externalNonce handled for each scope. Persisted across panel
// switches (component unmount/remount) so closing a tab that was opened via
// an external request does not re-open on remount, and also across full page
// refreshes so a stale nonce from detailPayloadByKind doesn't re-open the tab.
const lastExternalNonceStore = loaded.nonces;
const viewportStore = loaded.viewports;

// Drop any historical entries written under invalid scope keys (e.g. the
// transient `0` fallback used before activeProject resolved). Without this,
// a single corrupted bucket would surface tabs across unrelated projects.
let needsCleanupPersist = false;
for (const scopeKey of Array.from(store.keys())) {
  if (!isValidScopeKey(scopeKey)) {
    store.delete(scopeKey);
    needsCleanupPersist = true;
  }
}
for (const scopeKey of Array.from(lastExternalNonceStore.keys())) {
  if (!isValidScopeKey(scopeKey)) {
    lastExternalNonceStore.delete(scopeKey);
    needsCleanupPersist = true;
  }
}
for (const scopeKey of Array.from(viewportStore.keys())) {
  if (!isValidScopeKey(scopeKey)) {
    viewportStore.delete(scopeKey);
    needsCleanupPersist = true;
  }
}
function persist(): void {
  saveAllToStorage(store, lastExternalNonceStore, viewportStore);
}

if (needsCleanupPersist) persist();

export function getBrowserState(scopeKey: string): PersistedBrowserState | undefined {
  if (!isValidScopeKey(scopeKey)) return undefined;
  return store.get(scopeKey) ?? store.get(legacyLocalScopeKey(scopeKey) ?? '');
}

export function setBrowserState(scopeKey: string, state: PersistedBrowserState): void {
  if (!isValidScopeKey(scopeKey)) return;
  store.set(scopeKey, state);
  persist();
}

export function getLastExternalNonce(scopeKey: string): number | undefined {
  if (!isValidScopeKey(scopeKey)) return undefined;
  return (
    lastExternalNonceStore.get(scopeKey) ??
    lastExternalNonceStore.get(legacyLocalScopeKey(scopeKey) ?? '')
  );
}

export function setLastExternalNonce(scopeKey: string, nonce: number | undefined): void {
  if (!isValidScopeKey(scopeKey)) return;
  if (nonce === undefined) {
    lastExternalNonceStore.delete(scopeKey);
  } else {
    lastExternalNonceStore.set(scopeKey, nonce);
  }
  persist();
}

export function getBrowserViewport(scopeKey: string): DeviceViewport {
  if (!isValidScopeKey(scopeKey)) return DEFAULT_VIEWPORT;
  return (
    viewportStore.get(scopeKey) ??
    viewportStore.get(legacyLocalScopeKey(scopeKey) ?? '') ??
    DEFAULT_VIEWPORT
  );
}

export function setBrowserViewport(scopeKey: string, viewport: DeviceViewport): void {
  if (!isValidScopeKey(scopeKey)) return;
  if (viewport === DEFAULT_VIEWPORT) {
    viewportStore.delete(scopeKey);
  } else {
    viewportStore.set(scopeKey, viewport);
  }
  persist();
}

function readHistoryDump(): Record<string, BrowserHistoryEntry[]> {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) ?? '{}') as Record<
      string,
      BrowserHistoryEntry[]
    >;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeHistoryDump(dump: Record<string, BrowserHistoryEntry[]>): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(dump));
  } catch {
    // ignore quota / private mode
  }
}

function normalizeHistoryUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href.slice(0, MAX_URL_LENGTH);
  } catch {
    return null;
  }
}

function sanitizeHistoryEntries(entries: BrowserHistoryEntry[]): BrowserHistoryEntry[] {
  const sanitized = entries
    .filter(
      entry =>
        entry &&
        typeof entry.url === 'string' &&
        /^https?:\/\//.test(entry.url) &&
        typeof entry.visitedAt === 'number',
    )
    .flatMap(entry => {
      const url = normalizeHistoryUrl(entry.url);
      if (!url) return [];
      return [
        {
          url,
          title: typeof entry.title === 'string' ? entry.title.slice(0, 512) : '',
          favicon:
            typeof entry.favicon === 'string' && entry.favicon.length <= MAX_FAVICON_LENGTH
              ? entry.favicon
              : null,
          visitedAt: entry.visitedAt,
          visitId: typeof entry.visitId === 'string' ? entry.visitId : undefined,
        },
      ];
    });
  const uniqueEntries: BrowserHistoryEntry[] = [];
  const seenUrls = new Set<string>();
  const seenVisitIds = new Set<string>();
  for (const entry of sanitized.sort((a, b) => b.visitedAt - a.visitedAt)) {
    if (seenUrls.has(entry.url) || (entry.visitId && seenVisitIds.has(entry.visitId))) continue;
    seenUrls.add(entry.url);
    if (entry.visitId) seenVisitIds.add(entry.visitId);
    uniqueEntries.push(entry);
  }
  return uniqueEntries.slice(0, MAX_BROWSER_HISTORY_ENTRIES);
}

function loadGlobalBrowserHistory(): BrowserHistoryEntry[] {
  const dump = readHistoryDump();
  const history = sanitizeHistoryEntries(Object.values(dump).flat());
  if (Object.keys(dump).length !== 1 || !dump[GLOBAL_HISTORY_KEY]) {
    writeHistoryDump({ [GLOBAL_HISTORY_KEY]: history });
  }
  return history;
}

export function getBrowserHistory(): BrowserHistoryEntry[] {
  return loadGlobalBrowserHistory();
}

export function recordBrowserHistory(
  entry: Omit<BrowserHistoryEntry, 'visitedAt'>,
): BrowserHistoryEntry[] {
  const normalizedUrl = normalizeHistoryUrl(entry.url);
  if (!normalizedUrl) {
    return getBrowserHistory();
  }
  const next = sanitizeHistoryEntries([
    { ...entry, url: normalizedUrl, visitedAt: Date.now() },
    ...getBrowserHistory().filter(
      item => item.url !== normalizedUrl && (!entry.visitId || item.visitId !== entry.visitId),
    ),
  ]);
  writeHistoryDump({ [GLOBAL_HISTORY_KEY]: next });
  return next;
}

export function removeBrowserHistoryEntry(url: string): BrowserHistoryEntry[] {
  const next = getBrowserHistory().filter(entry => entry.url !== url);
  writeHistoryDump({ [GLOBAL_HISTORY_KEY]: next });
  return next;
}

export function clearBrowserHistory(): void {
  writeHistoryDump({ [GLOBAL_HISTORY_KEY]: [] });
}
