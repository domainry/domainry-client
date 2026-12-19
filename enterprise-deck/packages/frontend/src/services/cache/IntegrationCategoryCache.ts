import type { ComposioIntegrationItem } from '@verdent/shared';

const DB_NAME = 'VerdentIntegrationCategoryCache';
const DB_VERSION = 1;
const STORE_NAME = 'categories';
const CACHE_VERSION = 'v1';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 100;
const READ_TIMEOUT_MS = 1_000;

export type IntegrationCategoryCacheReadResult =
  | { status: 'hit'; items: ComposioIntegrationItem[] }
  | { status: 'miss' | 'expired' | 'error' };

export interface IntegrationCategoryCache {
  read(categoryId: string): Promise<IntegrationCategoryCacheReadResult>;
  write(
    categoryId: string,
    items: readonly ComposioIntegrationItem[],
  ): Promise<boolean>;
}

interface IntegrationCategoryCacheEntry {
  cacheKey: string;
  cacheScope: string;
  categoryId: string;
  cachedAt: number;
  lastAccessedAt: number;
  items: ComposioIntegrationItem[];
}

function normalizeCategoryId(categoryId: string): string {
  const normalized = categoryId.trim().toLowerCase();
  return normalized === 'others' ? 'other' : normalized;
}

function createCacheKey(cacheScope: string, categoryId: string): string {
  return JSON.stringify([CACHE_VERSION, cacheScope, categoryId]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const INTEGRATION_AUTH_STATUSES = new Set([
  'not_required',
  'not_connected',
  'connected',
  'expired',
  'disabled',
  'unknown',
]);

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isIntegrationCategory(value: unknown): boolean {
  return (
    value === undefined ||
    (isRecord(value) &&
      typeof value.id === 'string' &&
      typeof value.name === 'string')
  );
}

function isIntegrationItem(value: unknown): value is ComposioIntegrationItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.provider === 'composio' &&
    typeof value.toolkitSlug === 'string' &&
    value.toolkitSlug.trim().length > 0 &&
    typeof value.displayName === 'string' &&
    typeof value.description === 'string' &&
    typeof value.defaultPrompt === 'string' &&
    typeof value.authRequired === 'boolean' &&
    typeof value.authStatus === 'string' &&
    INTEGRATION_AUTH_STATUSES.has(value.authStatus) &&
    isOptionalString(value.logo) &&
    isOptionalString(value.connectedAccountId) &&
    isIntegrationCategory(value.category) &&
    typeof value.enabled === 'boolean' &&
    typeof value.available === 'boolean' &&
    typeof value.toolCount === 'number' &&
    Number.isFinite(value.toolCount)
  );
}

function cloneItems(
  items: readonly ComposioIntegrationItem[],
): ComposioIntegrationItem[] {
  return items.map(item => ({
    ...item,
    ...(item.category ? { category: { ...item.category } } : {}),
  }));
}

export function parseIntegrationCategoryCacheEntry(
  value: unknown,
  cacheScope: string,
  categoryId: string,
  now: number,
): IntegrationCategoryCacheReadResult {
  if (value === undefined) return { status: 'miss' };
  if (!isRecord(value)) return { status: 'error' };
  const canonicalCategoryId = normalizeCategoryId(categoryId);
  if (
    value.cacheKey !== createCacheKey(cacheScope, canonicalCategoryId) ||
    value.cacheScope !== cacheScope ||
    value.categoryId !== canonicalCategoryId ||
    typeof value.cachedAt !== 'number' ||
    !Number.isFinite(value.cachedAt) ||
    typeof value.lastAccessedAt !== 'number' ||
    !Number.isFinite(value.lastAccessedAt) ||
    !Array.isArray(value.items) ||
    !value.items.every(isIntegrationItem)
  ) {
    return { status: 'error' };
  }
  if (now - value.cachedAt > MAX_AGE_MS) return { status: 'expired' };
  return { status: 'hit', items: cloneItems(value.items) };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Integration category cache read timed out'));
    }, timeoutMs);
    promise.then(
      value => {
        window.clearTimeout(timer);
        resolve(value);
      },
      error => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

class IndexedDbIntegrationCategoryCache implements IntegrationCategoryCache {
  private database: IDBDatabase | null = null;
  private databasePromise: Promise<IDBDatabase> | null = null;

  constructor(private readonly cacheScope: string) {}

  async read(categoryId: string): Promise<IntegrationCategoryCacheReadResult> {
    const canonicalCategoryId = normalizeCategoryId(categoryId);
    if (!canonicalCategoryId) return { status: 'miss' };
    try {
      return await withTimeout(
        (async () => {
          const database = await this.getDatabase();
          return this.readEntry(database, canonicalCategoryId);
        })(),
        READ_TIMEOUT_MS,
      );
    } catch {
      return { status: 'error' };
    }
  }

  async write(
    categoryId: string,
    items: readonly ComposioIntegrationItem[],
  ): Promise<boolean> {
    const canonicalCategoryId = normalizeCategoryId(categoryId);
    if (!canonicalCategoryId) return false;
    try {
      const database = await this.getDatabase();
      const now = Date.now();
      await this.put(database, {
        cacheKey: createCacheKey(this.cacheScope, canonicalCategoryId),
        cacheScope: this.cacheScope,
        categoryId: canonicalCategoryId,
        cachedAt: now,
        lastAccessedAt: now,
        items: cloneItems(items),
      });
      await this.prune(database);
      return true;
    } catch {
      return false;
    }
  }

  private getDatabase(): Promise<IDBDatabase> {
    if (this.database) return Promise.resolve(this.database);
    if (this.databasePromise) return this.databasePromise;
    const databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Integration category cache is blocked'));
      request.onsuccess = () => {
        this.database = request.result;
        this.database.onversionchange = () => {
          this.database?.close();
          this.database = null;
          this.databasePromise = null;
        };
        resolve(request.result);
      };
      request.onupgradeneeded = () => {
        const database = request.result;
        if (database.objectStoreNames.contains(STORE_NAME)) return;
        const store = database.createObjectStore(STORE_NAME, {
          keyPath: 'cacheKey',
        });
        store.createIndex('lastAccessedAt', 'lastAccessedAt');
      };
    }).catch(error => {
      this.databasePromise = null;
      throw error;
    });
    this.databasePromise = databasePromise;
    return databasePromise;
  }

  private readEntry(
    database: IDBDatabase,
    categoryId: string,
  ): Promise<IntegrationCategoryCacheReadResult> {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const cacheKey = createCacheKey(this.cacheScope, categoryId);
      const request = store.get(cacheKey);
      let result: IntegrationCategoryCacheReadResult = { status: 'error' };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const entry: unknown = request.result;
        result = parseIntegrationCategoryCacheEntry(
          entry,
          this.cacheScope,
          categoryId,
          Date.now(),
        );
        if (result.status === 'hit' && isRecord(entry)) {
          store.put({ ...entry, lastAccessedAt: Date.now() });
        } else if (
          entry !== undefined &&
          (result.status === 'expired' || result.status === 'error')
        ) {
          store.delete(cacheKey);
        }
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  private put(
    database: IDBDatabase,
    entry: IntegrationCategoryCacheEntry,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(entry);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  private prune(database: IDBDatabase): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const countRequest = store.count();
      countRequest.onerror = () => reject(countRequest.error);
      countRequest.onsuccess = () => {
        let remainingToDelete = countRequest.result - MAX_ENTRIES;
        if (remainingToDelete <= 0) return;
        const cursorRequest = store.index('lastAccessedAt').openCursor();
        cursorRequest.onerror = () => reject(cursorRequest.error);
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor || remainingToDelete <= 0) return;
          cursor.delete();
          remainingToDelete -= 1;
          cursor.continue();
        };
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }
}

export function createIntegrationCategoryCache(
  cacheScope: string,
): IntegrationCategoryCache {
  return new IndexedDbIntegrationCategoryCache(cacheScope);
}
