/**
 * EditorPersistenceService - Manages editor state persistence
 *
 * Stores and restores editor tab state across sessions using IndexedDB.
 * 使用 JSON 序列化避免 Monaco 对象的 DataCloneError。
 */

import type { IUntypedFileEditorInput } from './FileEditorInput';
import type { IUntypedDiffEditorInput } from './DiffEditorInput';
import type * as monaco from 'monaco-editor';
import { safeStringify, safeParse } from '../../utils/marshalling';

// 业务层使用的接口（包含 Monaco 对象）
interface IPersistedEditorTab {
  type: 'file' | 'diff';
  input: IUntypedFileEditorInput | IUntypedDiffEditorInput;
  pinned: boolean;
  viewState?: monaco.editor.ICodeEditorViewState;
  position?: monaco.Position;
}

interface IPersistedEditorGroup {
  tabs: IPersistedEditorTab[];
  activeIndex: number;
}

// 存储层使用的序列化接口（Monaco 对象已转换为 JSON 字符串）
interface ISerializedEditorTab {
  type: 'file' | 'diff';
  input: IUntypedFileEditorInput | IUntypedDiffEditorInput;
  pinned: boolean;
  viewState?: string; // 序列化后的 ICodeEditorViewState
  position?: string; // 序列化后的 Position
}

interface ISerializedEditorGroup {
  tabs: ISerializedEditorTab[];
  activeIndex: number;
}

interface ISerializedWorkspaceState {
  workspaceId: string;
  groups: Record<string, ISerializedEditorGroup>; // 使用 Record 而非 Map
  lastUpdated: number;
}

// 兼容旧版本数据（用于读取）
interface IPersistedWorkspaceState {
  workspaceId: string;
  groups: Map<string, IPersistedEditorGroup> | Record<string, any>;
  lastUpdated: number;
}

const DB_NAME = 'VerdentDeckEditors';
const DB_VERSION = 1;
const STORE_NAME = 'editorState';

// 默认过期时间：90 天（编辑器状态比用户偏好更容易过时）
const DEFAULT_EXPIRY_DAYS = 90;

export class EditorPersistenceService {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private readonly expiryDays: number;

  constructor(expiryDays: number = DEFAULT_EXPIRY_DAYS) {
    this.expiryDays = expiryDays;
  }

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

        // Create object store if it doesn't exist
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const objectStore = db.createObjectStore(STORE_NAME, { keyPath: 'workspaceId' });
          objectStore.createIndex('lastUpdated', 'lastUpdated', { unique: false });
        }
      };
    });
  }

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
   * 检查工作区状态是否过期
   */
  private isExpired(lastUpdated: number): boolean {
    const expiryMs = this.expiryDays * 24 * 60 * 60 * 1000;
    return Date.now() - lastUpdated > expiryMs;
  }

  /**
   * 将业务层的 EditorGroup 序列化为存储层格式
   */
  private serializeGroup(group: IPersistedEditorGroup): ISerializedEditorGroup {
    return {
      tabs: group.tabs.map(tab => ({
        type: tab.type,
        input: tab.input,
        pinned: tab.pinned,
        // 序列化 Monaco 对象为 JSON 字符串
        viewState: tab.viewState ? safeStringify(tab.viewState) : undefined,
        position: tab.position ? safeStringify(tab.position) : undefined,
      })),
      activeIndex: group.activeIndex,
    };
  }

  /**
   * 将存储层的 EditorGroup 反序列化为业务层格式
   */
  private deserializeGroup(serialized: ISerializedEditorGroup): IPersistedEditorGroup {
    return {
      tabs: serialized.tabs.map(tab => ({
        type: tab.type,
        input: tab.input,
        pinned: tab.pinned,
        // 反序列化 JSON 字符串为 Monaco 对象
        viewState: tab.viewState
          ? safeParse<monaco.editor.ICodeEditorViewState>(tab.viewState)
          : undefined,
        position: tab.position ? safeParse<monaco.Position>(tab.position) : undefined,
      })),
      activeIndex: serialized.activeIndex,
    };
  }

  /**
   * Save editor group state for a workspace.
   */
  async saveGroup(
    workspaceId: string,
    groupId: string,
    group: IPersistedEditorGroup,
  ): Promise<void> {
    const db = await this.ensureDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      // Get existing workspace state
      const getRequest = store.get(workspaceId);

      getRequest.onsuccess = () => {
        const existingState: ISerializedWorkspaceState | undefined = getRequest.result;

        // 初始化或复制现有的 groups
        const groupsObj: Record<string, ISerializedEditorGroup> = existingState?.groups
          ? { ...existingState.groups }
          : {};

        // 序列化并更新当前 group
        groupsObj[groupId] = this.serializeGroup(group);

        // 构建新的状态对象
        const newState: ISerializedWorkspaceState = {
          workspaceId,
          groups: groupsObj,
          lastUpdated: Date.now(),
        };

        // 保存到 IndexedDB
        const putRequest = store.put(newState);
        putRequest.onsuccess = () => resolve();
        putRequest.onerror = () => {
          console.error('[EditorPersistence] 保存失败:', putRequest.error);
          reject(putRequest.error);
        };
      };

      getRequest.onerror = () => {
        console.error('[EditorPersistence] 读取失败:', getRequest.error);
        reject(getRequest.error);
      };
    });
  }

  /**
   * Load editor group state for a workspace.
   */
  async loadGroup(workspaceId: string, groupId: string): Promise<IPersistedEditorGroup | null> {
    const db = await this.ensureDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite'); // 改为 readwrite，支持删除过期数据
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(workspaceId);

      request.onsuccess = () => {
        try {
          const state: ISerializedWorkspaceState | undefined = request.result;
          if (!state) {
            resolve(null);
            return;
          }

          // 检查是否过期
          if (this.isExpired(state.lastUpdated)) {
            // 删除过期数据
            store.delete(workspaceId);
            resolve(null);
            return;
          }

          // 获取指定的 group
          const serializedGroup = state.groups[groupId];
          if (!serializedGroup) {
            resolve(null);
            return;
          }

          // 反序列化后返回
          const group = this.deserializeGroup(serializedGroup);
          resolve(group);
        } catch (error) {
          console.error('[EditorPersistence] 加载失败:', error);
          // 降级：返回 null，不影响编辑器正常使用
          resolve(null);
        }
      };

      request.onerror = () => {
        console.error('[EditorPersistence] 读取失败:', request.error);
        reject(request.error);
      };
    });
  }

  /**
   * Load all groups for a workspace.
   */
  async loadAllGroups(workspaceId: string): Promise<Map<string, IPersistedEditorGroup>> {
    const db = await this.ensureDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite'); // 改为 readwrite，支持删除过期数据
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(workspaceId);

      request.onsuccess = () => {
        try {
          const state: ISerializedWorkspaceState | undefined = request.result;
          if (!state) {
            resolve(new Map());
            return;
          }

          // 检查是否过期
          if (this.isExpired(state.lastUpdated)) {
            // 删除过期数据
            store.delete(workspaceId);
            resolve(new Map());
            return;
          }

          // 反序列化所有 groups
          const groupsMap = new Map<string, IPersistedEditorGroup>();
          Object.entries(state.groups).forEach(([key, serializedGroup]) => {
            try {
              const group = this.deserializeGroup(serializedGroup);
              groupsMap.set(key, group);
            } catch (error) {
              console.warn(`[EditorPersistence] 跳过损坏的 group: ${key}`, error);
              // 跳过单个损坏的 group，继续处理其他 group
            }
          });

          resolve(groupsMap);
        } catch (error) {
          console.error('[EditorPersistence] 加载所有 groups 失败:', error);
          // 降级：返回空 Map
          resolve(new Map());
        }
      };

      request.onerror = () => {
        console.error('[EditorPersistence] 读取失败:', request.error);
        reject(request.error);
      };
    });
  }

  /**
   * Clear all state for a workspace.
   */
  async clearWorkspace(workspaceId: string): Promise<void> {
    const db = await this.ensureDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(workspaceId);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all persisted state.
   */
  async clearAll(): Promise<void> {
    const db = await this.ensureDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * 清理所有过期的工作区状态
   *
   * 建议在应用启动时调用一次，清理过期数据释放空间
   *
   * @returns 清理的工作区数量
   */
  async cleanupExpired(): Promise<number> {
    const db = await this.ensureDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.openCursor();

      let cleanedCount = 0;

      request.onsuccess = event => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          const state: ISerializedWorkspaceState = cursor.value;

          // 检查是否过期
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
        console.error('[EditorPersistence] 清理过期数据失败:', request.error);
        reject(request.error);
      };
    });
  }

  /**
   * 获取所有工作区的统计信息
   *
   * @returns 总工作区数、过期工作区数、最早/最晚更新时间
   */
  async getStatistics(): Promise<{
    total: number;
    expired: number;
    oldestUpdate: number | null;
    newestUpdate: number | null;
  }> {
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
          const state: ISerializedWorkspaceState = cursor.value;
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
        console.error('[EditorPersistence] 获取统计信息失败:', request.error);
        reject(request.error);
      };
    });
  }

  /**
   * Close the database connection.
   */
  dispose(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

// Singleton instance
export const editorPersistenceService = new EditorPersistenceService();
