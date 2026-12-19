import type { ProjectSourceKind } from '../../models/projectSource';

export interface BrowserPreviewIntent {
  id: string;
  managerSessionId: string;
  projectId: number;
  projectSource: ProjectSourceKind;
  title: string | null;
  sourceUrl: string;
  urlPath: string;
  routes?: Array<{ path: string; label: string }>;
  updatedAt: number;
}

interface RecordBrowserPreviewIntentInput {
  managerSessionId?: string;
  projectId?: number;
  projectSource?: ProjectSourceKind;
  title?: string;
  url: string;
  routes?: Array<{ path: string; label: string }>;
}

const STORAGE_KEY = 'verdent.browser.preview-intents.v1';
const MAX_STORED_INTENTS = 50;
const listeners = new Set<() => void>();

function readIntents(): BrowserPreviewIntent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BrowserPreviewIntent[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      intent =>
        intent &&
        typeof intent.id === 'string' &&
        typeof intent.managerSessionId === 'string' &&
        typeof intent.projectId === 'number' &&
        (true) &&
        typeof intent.sourceUrl === 'string' &&
        typeof intent.urlPath === 'string' &&
        typeof intent.updatedAt === 'number',
    );
  } catch {
    return [];
  }
}

function writeIntents(intents: BrowserPreviewIntent[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(intents.slice(0, MAX_STORED_INTENTS)));
  } catch {
    // Ignore storage quota and private-mode failures.
  }
  for (const listener of listeners) listener();
}

function parsePreviewUrl(url: string): { origin: string; urlPath: string } | null {
  try {
    const parsed = new URL(url);
    return {
      origin: parsed.origin,
      urlPath: `${parsed.pathname}${parsed.search}${parsed.hash}`,
    };
  } catch {
    return null;
  }
}

export function recordBrowserPreviewIntent(input: RecordBrowserPreviewIntentInput): void {
  if (!input.managerSessionId || input.projectId === undefined) return;
  const parsedUrl = parsePreviewUrl(input.url);
  if (!parsedUrl) return;

  const projectSource = input.projectSource ?? 'local';
  const stablePreviewKey =
    `${projectSource}:${input.projectId}:${parsedUrl.origin}:${parsedUrl.urlPath}`;
  const id = `${input.managerSessionId}:${stablePreviewKey}`;
  const next: BrowserPreviewIntent = {
    id,
    managerSessionId: input.managerSessionId,
    projectId: input.projectId,
    projectSource,
    title: input.title?.trim() || null,
    sourceUrl: input.url,
    urlPath: parsedUrl.urlPath,
    ...(input.routes && input.routes.length > 0
      ? { routes: input.routes.map(route => ({ ...route })) }
      : {}),
    updatedAt: Date.now(),
  };
  const intents = readIntents().filter(intent => intent.id !== id);
  writeIntents([next, ...intents]);
  console.info(
    `[browser-new-tab] phase=intent.record manager=${input.managerSessionId} project=${projectSource}:${input.projectId} path=${parsedUrl.urlPath}`,
  );
}

export function listBrowserPreviewIntents(
  managerSessionId: string,
  limit = 8,
): BrowserPreviewIntent[] {
  return readIntents()
    .filter(intent => intent.managerSessionId === managerSessionId)
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, limit);
}

export function subscribeBrowserPreviewIntents(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
