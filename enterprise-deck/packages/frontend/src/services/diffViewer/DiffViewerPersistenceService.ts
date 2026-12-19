/**
 * DiffViewerPersistenceService - 管理 DiffViewer 视图状态持久化
 *
 * 使用 IndexedDB 存储滚动位置、展开的文件列表等状态，
 * 支持标签页切换时自动恢复状态。
 *
 * 架构参考：EditorPersistenceService
 */

// 持久化的视图状态
export interface IDiffViewerViewState {
  stateId: string; // 唯一标识
  scrollOffset: number; // 虚拟列表滚动位置
  expandedFiles: string[]; // 展开的文件路径数组
  activeFilePath: string | null; // 当前激活的文件
  searchQuery?: string; // 搜索关键词（可选，兼容旧数据）
  lastUpdated: number; // 更新时间戳
}

// 保存时传入的状态（不含 stateId 和 lastUpdated）
export type IDiffViewerViewStateInput = Omit<IDiffViewerViewState, 'stateId' | 'lastUpdated'>;

const DB_NAME = 'VerdentDeckDiffViewer';
const DB_VERSION = 1;
const STORE_NAME = 'diffViewerState';

// 默认过期时间：30 天
const DEFAULT_EXPIRY_DAYS = 30;

export class DiffViewerPersistenceService {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private readonly expiryDays: number;

  constructor(expiryDays: number = DEFAULT_EXPIRY_DAYS) {
    this.expiryDays = expiryDays;
  }

  /**
   * 初始化 IndexedDB 数据库
   */
  private async initDB(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = event => {
        const db = (event.target as IDBOpenDBRequest).result;

        // 创建 object store（如不存在）
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const objectStore = db.createObjectStore(STORE_NAME, { keyPath: 'stateId' });
          objectStore.createIndex('lastUpdated', 'lastUpdated', { unique: false });
        }
      };
    });
  }

  /**
   * 确保数据库已初始化
   */
  private async ensureDB(): Promise<IDBDatabase> {
    if (!this.initPromise) {
      this.initPromise = this.initDB();
    }

    await this.initPromise;

    if (!this.db) {
      throw new Error('Database not initialized');
    }
    return this.db;
  }

  /**
   * 检查状态是否过期
   */
  private isExpired(lastUpdated: number): boolean {
    const expiryMs = this.expiryDays * 24 * 60 * 60 * 1000;
    return Date.now() - lastUpdated > expiryMs;
  }

  /**
   * 保存视图状态
   *
   * @param stateId - 唯一标识（如 step:sessionId:messageId）
   * @param state - 视图状态
   */
  async saveState(stateId: string, state: IDiffViewerViewStateInput): Promise<void> {
    try {
      const db = await this.ensureDB();

      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);

        const fullState: IDiffViewerViewState = {
          stateId,
          ...state,
          lastUpdated: Date.now(),
        };

        const request = store.put(fullState);

        request.onsuccess = () => resolve();
        request.onerror = () => {
          console.error('[DiffViewerPersistence] 保存失败:', request.error);
          reject(request.error);
        };
      });
    } catch (error) {
      // 降级处理：IndexedDB 不可用时静默失败
      console.warn('[DiffViewerPersistence] 保存失败，降级处理:', error);
    }
  }

  /**
   * 加载视图状态
   *
   * @param stateId - 唯一标识
   * @returns 视图状态，如果不存在或已过期则返回 null
   */
  async loadState(stateId: string): Promise<IDiffViewerViewState | null> {
    try {
      const db = await this.ensureDB();

      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(stateId);

        request.onsuccess = () => {
          const state: IDiffViewerViewState | undefined = request.result;

          if (!state) {
            resolve(null);
            return;
          }

          // 检查是否过期
          if (this.isExpired(state.lastUpdated)) {
            store.delete(stateId);
            resolve(null);
            return;
          }

          resolve(state);
        };

        request.onerror = () => {
          console.error('[DiffViewerPersistence] 加载失败:', request.error);
          reject(request.error);
        };
      });
    } catch (error) {
      // 降级处理：返回 null，使用默认初始状态
      console.warn('[DiffViewerPersistence] 加载失败，降级处理:', error);
      return null;
    }
  }

  /**
   * 清除指定状态
   */
  async clearState(stateId: string): Promise<void> {
    try {
      const db = await this.ensureDB();

      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(stateId);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (error) {
      console.warn('[DiffViewerPersistence] 清除失败:', error);
    }
  }

  /**
   * 清除所有状态
   */
  async clearAll(): Promise<void> {
    try {
      const db = await this.ensureDB();

      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.clear();

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (error) {
      console.warn('[DiffViewerPersistence] 清除全部失败:', error);
    }
  }

  /**
   * 清理所有过期状态
   *
   * 建议在应用启动时调用一次
   *
   * @returns 清理的状态数量
   */
  async cleanupExpired(): Promise<number> {
    try {
      const db = await this.ensureDB();

      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.openCursor();

        let cleanedCount = 0;

        request.onsuccess = event => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
          if (cursor) {
            const state: IDiffViewerViewState = cursor.value;

            if (this.isExpired(state.lastUpdated)) {
              cursor.delete();
              cleanedCount++;
            }

            cursor.continue();
          } else {
            resolve(cleanedCount);
          }
        };

        request.onerror = () => {
          console.error('[DiffViewerPersistence] 清理过期数据失败:', request.error);
          reject(request.error);
        };
      });
    } catch (error) {
      console.warn('[DiffViewerPersistence] 清理过期数据失败:', error);
      return 0;
    }
  }

  /**
   * 获取统计信息
   */
  async getStatistics(): Promise<{
    total: number;
    expired: number;
    oldestUpdate: number | null;
    newestUpdate: number | null;
  }> {
    try {
      const db = await this.ensureDB();

      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.openCursor();

        let total = 0;
        let expired = 0;
        let oldestUpdate: number | null = null;
        let newestUpdate: number | null = null;

        request.onsuccess = event => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
          if (cursor) {
            const state: IDiffViewerViewState = cursor.value;
            total++;

            if (this.isExpired(state.lastUpdated)) {
              expired++;
            }

            if (oldestUpdate === null || state.lastUpdated < oldestUpdate) {
              oldestUpdate = state.lastUpdated;
            }
            if (newestUpdate === null || state.lastUpdated > newestUpdate) {
              newestUpdate = state.lastUpdated;
            }

            cursor.continue();
          } else {
            resolve({ total, expired, oldestUpdate, newestUpdate });
          }
        };

        request.onerror = () => {
          console.error('[DiffViewerPersistence] 获取统计信息失败:', request.error);
          reject(request.error);
        };
      });
    } catch (error) {
      console.warn('[DiffViewerPersistence] 获取统计信息失败:', error);
      return { total: 0, expired: 0, oldestUpdate: null, newestUpdate: null };
    }
  }

  /**
   * 关闭数据库连接
   */
  dispose(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

// 单例导出（30 天过期）
export const diffViewerPersistenceService = new DiffViewerPersistenceService(30);
