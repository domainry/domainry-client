/**
 * EditorGroupStore - State management for editor group UI
 *
 * Manages loading/error states for editors.
 * Follows service-store-sdk pattern with StoreBase.
 *
 * 注意：此 Store 不使用 @Injectable 装饰器，而是在 WorkspaceEditorProvider 中动态注册到 workspace-scoped 容器
 */

import type { IServiceContainer } from '@verdent/service-store-sdk';
import { StoreBase } from '@verdent/service-store-sdk';

interface EditorGroupStoreOptions {
  // 传入 ServiceProvider 的容器，确保 Store 能正确初始化
  container?: IServiceContainer;
}

// State type
export type EditorGroupState = {
  // Loading states - key is editor unique ID（文件初次加载）
  loadingEditors: Map<string, boolean>;

  // Saving states - key is editor unique ID（文件保存中）
  savingEditors: Map<string, boolean>;

  // Error states - key is editor unique ID
  editorErrors: Map<string, string | null>;

  // Save conflict states - key is editor unique ID
  saveConflicts: Map<string, { currentMtime: number; expectedMtime: number }>;
};

// Actions type
export type EditorGroupActions = {
  setEditorLoading: (editorId: string, loading: boolean) => void;
  setEditorSaving: (editorId: string, saving: boolean) => void;
  setEditorError: (editorId: string, error: string | null) => void;
  clearEditorState: (editorId: string) => void;
  setSaveConflict: (
    editorId: string,
    conflict: { currentMtime: number; expectedMtime: number } | null,
  ) => void;
};

export class EditorGroupStore extends StoreBase<EditorGroupState, EditorGroupActions> {
  constructor(options?: EditorGroupStoreOptions) {
    super(
      {
        loadingEditors: new Map(),
        savingEditors: new Map(),
        editorErrors: new Map(),
        saveConflicts: new Map(),
      },
      {
        // No persistence needed for loading/error/saving states
        // 传递容器引用，避免在手动实例化时跳过初始化流程
        container: options?.container,
      },
    );
  }

  protected createActions(set: any, get: any): EditorGroupActions {
    return {
      setEditorLoading: (editorId: string, loading: boolean) => {
        set((state: EditorGroupState) => {
          const newMap = new Map(state.loadingEditors);
          newMap.set(editorId, loading);
          return { loadingEditors: newMap };
        });
      },

      setEditorSaving: (editorId: string, saving: boolean) => {
        set((state: EditorGroupState) => {
          const newMap = new Map(state.savingEditors);
          newMap.set(editorId, saving);
          return { savingEditors: newMap };
        });
      },

      setEditorError: (editorId: string, error: string | null) => {
        set((state: EditorGroupState) => {
          const newMap = new Map(state.editorErrors);
          newMap.set(editorId, error);
          return { editorErrors: newMap };
        });
      },

      clearEditorState: (editorId: string) => {
        set((state: EditorGroupState) => {
          const newLoadingMap = new Map(state.loadingEditors);
          const newSavingMap = new Map(state.savingEditors);
          const newErrorMap = new Map(state.editorErrors);
          const newConflictMap = new Map(state.saveConflicts);
          newLoadingMap.delete(editorId);
          newSavingMap.delete(editorId);
          newErrorMap.delete(editorId);
          newConflictMap.delete(editorId);
          return {
            loadingEditors: newLoadingMap,
            savingEditors: newSavingMap,
            editorErrors: newErrorMap,
            saveConflicts: newConflictMap,
          };
        });
      },

      setSaveConflict: (
        editorId: string,
        conflict: { currentMtime: number; expectedMtime: number } | null,
      ) => {
        set((state: EditorGroupState) => {
          const newMap = new Map(state.saveConflicts);
          if (conflict) {
            newMap.set(editorId, conflict);
          } else {
            newMap.delete(editorId);
          }
          return { saveConflicts: newMap };
        });
      },
    };
  }

  /**
   * Check if a specific editor is loading
   */
  isEditorLoading(editorId: string): boolean {
    return this.getState().loadingEditors.get(editorId) ?? false;
  }

  /**
   * Check if a specific editor is saving
   */
  isEditorSaving(editorId: string): boolean {
    return this.getState().savingEditors.get(editorId) ?? false;
  }

  /**
   * Get error for a specific editor
   */
  getEditorError(editorId: string): string | null {
    return this.getState().editorErrors.get(editorId) ?? null;
  }
}
