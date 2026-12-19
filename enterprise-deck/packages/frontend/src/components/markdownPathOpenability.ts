import type { ProjectSourceKind } from '@/models/projectSource';

export type OpenablePathType = 'file' | 'directory' | null;

export interface PathOpenableCacheIdentity {
  projectSource: ProjectSourceKind | undefined;
  projectId: number | undefined;
  workspaceId: string | undefined;
}

interface PathOpenabilityCacheEntry {
  isOpenable: boolean;
  checkedAt: number;
}

interface ProbePathTypeOptions {
  identity: PathOpenableCacheIdentity;
  filePath: string;
  checkPathType: () => Promise<OpenablePathType>;
  retryDelaysMs?: readonly number[];
}

const DEFAULT_RETRY_DELAYS_MS = [0, 300] as const;
const NEGATIVE_CACHE_TTL_MS = 1_000;
const MAX_CACHE_ENTRIES = 512;
const pathOpenableCache = new Map<string, PathOpenabilityCacheEntry>();
const pathTypeCache = new Map<string, Exclude<OpenablePathType, null>>();
const pathTypeProbeInflight = new Map<string, Promise<OpenablePathType>>();

function pathOpenableKey(
  identity: PathOpenableCacheIdentity,
  filePath: string,
): string {
  return `${identity.projectSource ?? 'local'}::${identity.projectId ?? ''}::${identity.workspaceId ?? ''}::${filePath}`;
}

function trimCache(): void {
  while (pathOpenableCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = pathOpenableCache.keys().next().value;
    if (oldestKey === undefined) return;
    pathOpenableCache.delete(oldestKey);
    pathTypeCache.delete(oldestKey);
  }
}

export function getCachedPathOpenability(
  identity: PathOpenableCacheIdentity,
  filePath: string,
): boolean | undefined {
  const key = pathOpenableKey(identity, filePath);
  const cached = pathOpenableCache.get(key);
  if (!cached) return undefined;
  if (!cached.isOpenable && Date.now() - cached.checkedAt > NEGATIVE_CACHE_TTL_MS) {
    pathOpenableCache.delete(key);
    return undefined;
  }
  return cached.isOpenable;
}

export function cachePathOpenability(
  identity: PathOpenableCacheIdentity,
  filePaths: readonly string[],
  isOpenable: boolean,
): void {
  const checkedAt = Date.now();
  for (const filePath of new Set(filePaths)) {
    pathOpenableCache.set(pathOpenableKey(identity, filePath), { isOpenable, checkedAt });
  }
  trimCache();
}

export function getCachedPathType(
  identity: PathOpenableCacheIdentity,
  filePath: string,
): Exclude<OpenablePathType, null> | undefined {
  return pathTypeCache.get(pathOpenableKey(identity, filePath));
}

export function cachePathType(
  identity: PathOpenableCacheIdentity,
  filePaths: readonly string[],
  pathType: Exclude<OpenablePathType, null>,
): void {
  for (const filePath of new Set(filePaths)) {
    pathTypeCache.set(pathOpenableKey(identity, filePath), pathType);
  }
}

function waitForRetry(delayMs: number): Promise<void> {
  if (delayMs === 0) return Promise.resolve();
  return new Promise(resolve => window.setTimeout(resolve, delayMs));
}

/**
 * Shares one filesystem probe across streaming renders and remounts. Positive
 * results stay cached; negative results expire so a file created shortly after
 * its Markdown reference can become clickable on a later mount.
 */
export function probePathTypeWithCache({
  identity,
  filePath,
  checkPathType,
  retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
}: ProbePathTypeOptions): Promise<OpenablePathType> {
  const cachedType = getCachedPathType(identity, filePath);
  if (cachedType) return Promise.resolve(cachedType);
  if (getCachedPathOpenability(identity, filePath) === false) return Promise.resolve(null);

  const key = pathOpenableKey(identity, filePath);
  const existing = pathTypeProbeInflight.get(key);
  if (existing) return existing;

  const request = (async () => {
    let pathType: OpenablePathType = null;
    for (const delayMs of retryDelaysMs) {
      await waitForRetry(delayMs);
      pathType = await checkPathType();
      if (pathType !== null) break;
    }
    cachePathOpenability(identity, [filePath], pathType !== null);
    if (pathType) cachePathType(identity, [filePath], pathType);
    return pathType;
  })();

  pathTypeProbeInflight.set(key, request);
  const clearInflight = () => {
    if (pathTypeProbeInflight.get(key) === request) pathTypeProbeInflight.delete(key);
  };
  void request.then(clearInflight, clearInflight);
  return request;
}
