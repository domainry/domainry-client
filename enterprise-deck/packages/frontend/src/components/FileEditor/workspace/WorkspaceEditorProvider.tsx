import { workspaceContainerRegistry } from '../../../services/WorkspaceContainerRegistry';
/**
 * WorkspaceEditorProvider - Context provider for EditorService
 *
 * Creates and manages EditorService at workspace level.
 * Handles persistence and restoration of editor state.
 * Uses ServiceProvider for dependency injection with isolated scope.
 */

import { ServiceProvider, useContainer, useService } from '@verdent/service-store-sdk';
import { reaction } from 'mobx';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FILE_SERVICE } from '../../../constants/fileExplorerTokens';
import { appController } from '../../../models/AppController';
import { EditorGroupStore } from '../../../models/editor/EditorGroupStore';
import type { ModelEventSource, ModelTransport } from '../../../models/modelTransport';
import type { ProjectSourceKind } from '../../../models/projectSource';
import { relativePath } from '../../../platform/common/path';
import type { FileService } from '../../../platform/services/fileService';
import {
  DiffEditorInput,
  EditorService,
  editorPersistenceService,
  ensureEditorServicesRegistered,
  FileEditorInput,
  type IEditorTabState,
  type IUntypedFileEditorInput,
} from '../../../services/editor';
import { AutoSaveService } from '../../../services/editor/AutoSaveService';
import { EditorGroupService } from '../../../services/editor/EditorGroupService';
import { FileWatcherService } from '../../../services/editor/FileWatcherService';
import { logTransportTrace } from '../../../services/transportDebug';

import type { EditorPaneOverrides } from './editorPaneOverrides';
import { WorkspaceEditorContext, type WorkspaceEditorContextValue } from './WorkspaceEditorContext';

// 确保所有服务已注册
ensureEditorServicesRegistered();

// Re-export context value type and hooks for convenience
export { useWorkspaceEditor, useWorkspaceEditorOptional } from './useWorkspaceEditor';
export type { WorkspaceEditorContextValue } from './WorkspaceEditorContext';

/**
 * 序列化 tab 状态为可持久化的格式
 * 提取为独立函数避免代码重复
 */
function serializeTabs(tabs: IEditorTabState[]) {
  return tabs
    .map(tabState => {
      const input = tabState.input;

      // 支持 FileEditorInput
      if (input instanceof FileEditorInput) {
        const untyped = input.toUntyped();
        if (!untyped) return null;
        return {
          type: 'file' as const,
          input: untyped,
          pinned: tabState.pinned,
          viewState: tabState.viewState,
          position: tabState.position,
        };
      }

      // 支持 DiffEditorInput
      if (input instanceof DiffEditorInput) {
        const untyped = input.toUntyped();
        if (!untyped) return null;
        return {
          type: 'diff' as const,
          input: untyped,
          pinned: tabState.pinned,
          viewState: tabState.viewState,
          position: tabState.position,
        };
      }

      // 其他类型暂不支持持久化
      return null;
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);
}

/**
 * 类型守卫：检查持久化数据是否为 FileEditorInput
 */
function isFileEditorInput(input: unknown): input is IUntypedFileEditorInput {
  return (
    typeof input === 'object' &&
    input !== null &&
    'resource' in input &&
    typeof (input as { resource: unknown }).resource === 'string'
  );
}

export interface WorkspaceEditorProviderProps {
  workspaceId: string;
  servicesKey?: string;
  workingDir: string;
  projectId: number;
  children: React.ReactNode;
  /**
   * Whether to restore editor state from persistence.
   * Default: true
   */
  restoreState?: boolean;
  editorPaneOverrides?: EditorPaneOverrides;
  transport?: ModelTransport;
  eventSource?: ModelEventSource;
  projectSource?: ProjectSourceKind;
}

export function WorkspaceEditorProvider(props: WorkspaceEditorProviderProps) {
  const { children, ...restProps } = props;

  return (
    <ServiceProvider>
      <WorkspaceEditorProviderInner {...restProps}>{children}</WorkspaceEditorProviderInner>
    </ServiceProvider>
  );
}

function WorkspaceEditorProviderInner(props: WorkspaceEditorProviderProps) {
  const {
    workspaceId,
    servicesKey = workspaceId,
    workingDir,
    projectId,
    children,
    restoreState = true,
    editorPaneOverrides,
    transport,
    eventSource,
    projectSource,
  } = props;
  const container = useContainer();

  const [isRestoring, setIsRestoring] = useState(false);

  // 获取或创建 workspace-scoped 服务集合
  // 每个 workspace 有独立的服务实例，用于状态隔离
  const services = useMemo(() => {
    const createServices = () => {
      const editorService = new EditorService({
        workspaceId,
        workingDir,
        projectId,
        transport,
        eventSource,
        projectSource,
      });

      const editorGroupStore = new EditorGroupStore({ container });
      const editorGroupService = new EditorGroupService(editorService, editorGroupStore);
      const autoSaveService = new AutoSaveService(editorService, editorGroupService, {
        enabled: appController.settings?.editor?.autoSave ?? false,
        delay: appController.settings?.editor?.autoSaveDelay ?? 1000,
      });
      autoSaveService.registerGroup('default');

      const fileWatcherService = new FileWatcherService(editorService, projectId);
      fileWatcherService.start();

      editorGroupService.setFileWatcherService(fileWatcherService);

      return {
        editorService,
        editorGroupService,
        editorGroupStore,
        autoSaveService,
        fileWatcherService,
      };
    };

    if (!restoreState) {
      const freshServices = createServices();
      workspaceContainerRegistry.forceSet(servicesKey, freshServices);
      return freshServices;
    }

    const existingServices = workspaceContainerRegistry.get(servicesKey);
    if (
      existingServices &&
      ((transport && existingServices.editorService.modelTransport !== transport) ||
        (eventSource && existingServices.editorService.modelEventSource !== eventSource) ||
        (projectSource && existingServices.editorService.projectSource !== projectSource))
    ) {
      logTransportTrace('WorkspaceEditorProvider.registryTransportMismatch', {
        workspaceId,
        projectId,
        workingDir,
        currentTransport: existingServices.editorService.modelTransport,
        transport,
      });
      return createServices();
    }

    return workspaceContainerRegistry.getOrCreate(servicesKey, createServices);
  }, [
    workspaceId,
    servicesKey,
    container,
    restoreState,
    transport,
    eventSource,
    projectSource,
  ]);

  const {
    editorService,
    editorGroupService,
    editorGroupStore,
    autoSaveService,
    fileWatcherService,
  } = services;
  const defaultGroup = editorService.getOrCreateGroup('default');
  const fileService = useService<FileService>(FILE_SERVICE);

  useEffect(() => {
    if (!restoreState) return;
    if (workspaceContainerRegistry.get(servicesKey) === services) return;
    workspaceContainerRegistry.forceSet(servicesKey, services);
  }, [servicesKey, restoreState, services]);

  // 订阅 FileService 的文件操作事件，用于响应文件重命名和删除
  useEffect(() => {
    if (fileService) {
      editorGroupService.subscribeToFileOperations(fileService);
    }
  }, [fileService, editorGroupService]);

  // Register editor navigation shortcuts (goBack / goForward).
  // Only the workspace-bound provider (restoreState=true) registers these;
  // the always-resident manager-standalone provider (restoreState=false)
  // must not compete for the same shortcuts.
  useEffect(() => {
    if (!restoreState) return;
    return appController.shortcut.listenCommands({
      'workbench.editor.goBack': () => {
        editorService.goBack();
      },
      'workbench.editor.goForward': () => {
        editorService.goForward();
      },
    });
  }, [editorService, restoreState]);

  // Restore state on mount
  useEffect(() => {
    if (!restoreState) return;

    const restoreEditorState = async () => {
      try {
        setIsRestoring(true);

        const persistedGroup = await editorPersistenceService.loadGroup(workspaceId, 'default');
        if (!persistedGroup) {
          setIsRestoring(false);
          return;
        }

        // Restore tabs
        for (const persistedTab of persistedGroup.tabs) {
          try {
            if (persistedTab.type === 'file' && isFileEditorInput(persistedTab.input)) {
              const fileInput = persistedTab.input;

              // Extract file path from resource using relativePath utility
              // Format: {workingDir}/{filePath}
              const filePath = relativePath(workingDir, fileInput.resource);

              const input = new FileEditorInput({
                filePath,
                workingDir,
                projectId,
                modelCache: editorService.modelCache,
                transport: editorService.modelTransport,
              });

              await defaultGroup.openEditor(input, {
                pinned: persistedTab.pinned,
                preserveFocus: true,
              });

              // Restore view state and position
              if (persistedTab.viewState) {
                defaultGroup.updateViewState(input, persistedTab.viewState);
              }
              if (persistedTab.position) {
                defaultGroup.updatePosition(input, persistedTab.position);
              }
            }
            // TODO: Support diff and other tab types
          } catch (error) {
            console.warn('Failed to restore tab:', persistedTab, error);
          }
        }

        // Restore active tab
        if (
          !defaultGroup.activeTab &&
          persistedGroup.activeIndex >= 0 &&
          persistedGroup.activeIndex < defaultGroup.count
        ) {
          defaultGroup.setActiveEditor(persistedGroup.activeIndex);
        }
      } catch (error) {
        console.error('Failed to restore editor state:', error);
      } finally {
        setIsRestoring(false);
      }
    };

    void restoreEditorState();
  }, [
    workspaceId,
    workingDir,
    projectId,
    restoreState,
    defaultGroup,
    editorService.modelCache,
    editorService.modelTransport,
  ]);

  // 使用 MobX reaction 监听 tabs 和 activeTab 变化，触发持久化
  useEffect(() => {
    if (!restoreState) return;

    let timeoutId: NodeJS.Timeout | undefined;

    const persistEditorState = async () => {
      try {
        const tabs = serializeTabs(defaultGroup.tabs);
        const activeIndex = defaultGroup.activeTab
          ? defaultGroup.tabs.indexOf(defaultGroup.activeTab)
          : -1;

        await editorPersistenceService.saveGroup(workspaceId, 'default', {
          tabs,
          activeIndex,
        });
      } catch (error) {
        console.error('Failed to persist editor state:', error);
      }
    };

    // 使用 MobX reaction 监听 observable 变化，避免无限循环
    const dispose = reaction(
      () => ({
        // 创建快照以避免引用比较问题
        tabsSnapshot: defaultGroup.tabs.slice(),
        activeTab: defaultGroup.activeTab,
      }),
      () => {
        // Debounce persistence
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          void persistEditorState();
        }, 300);
      },
    );

    return () => {
      dispose();
      clearTimeout(timeoutId);
    };
  }, [workspaceId, restoreState]);

  const value: WorkspaceEditorContextValue = {
    editorService,
    editorGroupService,
    editorGroupStore,
    defaultGroup,
    isRestoring,
    autoSaveService,
    fileWatcherService,
    editorPaneOverrides,
  };

  // 组件卸载时立即保存状态（避免 debounce 延迟丢失）
  const ownedServicesRef = useRef(services);
  ownedServicesRef.current = services;

  useEffect(() => {
    return () => {
      // 立即保存状态（不等待 debounce）
      const tabs = serializeTabs(defaultGroup.tabs);
      const activeIndex = defaultGroup.activeTab
        ? defaultGroup.tabs.indexOf(defaultGroup.activeTab)
        : -1;

      // 使用 void 避免未处理的 Promise 警告
      void editorPersistenceService
        .saveGroup(workspaceId, 'default', {
          tabs,
          activeIndex,
        })
        .catch(error => {
          console.error('[WorkspaceEditorProviderInner] Failed to save state on unmount:', error);
        });

      // For ephemeral providers (e.g. `manager-standalone` under the Manager
      // window, which is unmounted whenever a Task opens and remounted when
      // it closes), dispose the cached services so the next mount rebuilds
      // them with the fresh ServiceProvider `container`. Without this, the
      // registry keeps a stale EditorGroupStore bound to a detached container
      // and subsequent openFile() calls have no effect on the React tree.
      //
      // IMPORTANT: only close when the registry still holds OUR services.
      // When React commits a new subtree before running the old tree's
      // cleanup (e.g. Task-closed → StandaloneEditorPane remount), the new
      // tree may have already registered fresh services under the same
      // workspaceId. Closing blindly would wipe those brand-new services.
      if (!restoreState) {
        const current = workspaceContainerRegistry.get(servicesKey);
        if (current && current === ownedServicesRef.current) {
          workspaceContainerRegistry.close(servicesKey);
        }
      }
    };
  }, [workspaceId, servicesKey, defaultGroup, editorPersistenceService, restoreState]);

  return (
    <WorkspaceEditorContext.Provider value={value}>
      {children}
    </WorkspaceEditorContext.Provider>
  );
}
