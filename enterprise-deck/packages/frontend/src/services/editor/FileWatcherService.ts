import type { FileChangeEvent } from '@verdent/main/types';
import { BaseService } from '@verdent/service-store-sdk';
import { joinPath } from '../../platform/common/path';
import { CsvEditorInput } from './CsvEditorInput';
import { DiffEditorInput } from './DiffEditorInput';
import type { EditorService } from './EditorService';
import { FileEditorInput } from './FileEditorInput';
import { GitTextEditorModel } from './GitTextEditorModel';
import { ImageEditorInput } from './ImageEditorInput';
import { MediaEditorInput } from './MediaEditorInput';
import { OfficeEditorInput } from './OfficeEditorInput';
import { PdfEditorInput } from './PdfEditorInput';
import { TextEditorModel } from './TextEditorModel';
import { XlsxEditorInput } from './XlsxEditorInput';

/**
 * FileWatcherService - 监听文件系统变化并更新编辑器模型
 *
 * 采用 VSCode 的简化策略：
 * - 只依赖 isDirty 状态判断是否重新加载
 * - 保存后 isDirty 自动变为 false，下次文件变化自动触发 reload
 * - 无需额外的 pendingSaves 状态管理
 *
 * 参考 VS Code TextDocumentContentProvider.onDidChange 机制：
 * - git:changed 事件触发时，刷新所有打开的 Git 虚拟文档
 * - file:changed 只刷新普通文件，Git 虚拟文档由 git:changed 处理
 */
export class FileWatcherService extends BaseService {
  private fileUnsubscribe: (() => void) | null = null;
  private gitUnsubscribe: (() => void) | null = null;
  private repoTreeUnsubscribe: (() => void) | null = null;

  constructor(
    private readonly editorService: EditorService,
    private readonly projectId: number,
  ) {
    super();
  }

  start(): void {
    if (!this.fileUnsubscribe) {
      this.fileUnsubscribe = this.editorService.modelEventSource.on(
        'file:changed',
        (data: FileChangeEvent) => {
          if (data.projectId !== this.projectId) {
            return;
          }
          if (data.workingPath !== this.editorService.workingDir) {
            return;
          }

          for (const change of data.changes) {
            if (!['change', 'add', 'unlink'].includes(change.type)) {
              continue;
            }

            this.handleChange(change.relativePath, change.type);
          }
        },
      );
    }

    if (!this.gitUnsubscribe) {
      this.gitUnsubscribe = this.editorService.modelEventSource.on('git:changed', data => {
        if (data.projectId !== this.projectId) return;
        if (data.workingPath !== this.editorService.workingDir) return;

        this.handleGitChanged();
      });
    }

    if (!this.repoTreeUnsubscribe) {
      this.repoTreeUnsubscribe = this.editorService.modelEventSource.on('repo:tree-changed', () => {
        this.handleGitChanged();
      });
    }
  }

  override dispose(): void {
    if (this.fileUnsubscribe) {
      this.fileUnsubscribe();
      this.fileUnsubscribe = null;
    }
    if (this.gitUnsubscribe) {
      this.gitUnsubscribe();
      this.gitUnsubscribe = null;
    }
    if (this.repoTreeUnsubscribe) {
      this.repoTreeUnsubscribe();
      this.repoTreeUnsubscribe = null;
    }
    super.dispose();
  }

  /**
   * 获取当前打开的编辑器中的所有 Git 虚拟文档模型
   * 只刷新当前可见的模型，避免刷新已关闭的模型
   */
  private getOpenGitModels(): Set<GitTextEditorModel> {
    const gitModels = new Set<GitTextEditorModel>();
    const modelCache = this.editorService.modelCache;

    for (const group of this.editorService.editorGroups) {
      for (const tab of group.tabs) {
        const input = tab.input;

        if (input instanceof DiffEditorInput) {
          const originalInput = input.original;
          const modifiedInput = input.modified;

          if (originalInput instanceof FileEditorInput && originalInput.gitRef) {
            const model = modelCache.get(originalInput.resource);
            if (model instanceof GitTextEditorModel) {
              gitModels.add(model);
            }
          }

          if (modifiedInput instanceof FileEditorInput && modifiedInput.gitRef) {
            const model = modelCache.get(modifiedInput.resource);
            if (model instanceof GitTextEditorModel) {
              gitModels.add(model);
            }
          }
        }
      }
    }

    return gitModels;
  }

  /**
   * 处理 Git 状态变化，刷新当前打开的 Git 虚拟文档
   * 参考 VS Code TextDocumentContentProvider.onDidChange 机制
   * 只刷新当前打开的编辑器中的模型，避免不必要的 IO
   */
  private handleGitChanged(): void {
    const gitModels = this.getOpenGitModels();

    for (const model of gitModels) {
      if (model.projectId !== this.projectId) continue;
      if (model.workspaceId && model.workspaceId !== this.editorService.workspaceId) continue;

      void model.reload();
    }
  }

  /**
   * 处理文件变化，只刷新普通文件模型
   * Git 虚拟文档由 git:changed 事件处理，避免不必要的刷新
   */
  private handleChange(relativePath: string, type: string): void {
    const workingDir = this.editorService.workingDir;
    const modelCache = this.editorService.modelCache;

    const resourceUri = joinPath(workingDir, relativePath);
    const model = modelCache.get(resourceUri);

    for (const group of this.editorService.editorGroups) {
      for (const tab of group.tabs) {
        const input = tab.input;
        if (
          !(
            input instanceof ImageEditorInput ||
            input instanceof CsvEditorInput ||
            input instanceof OfficeEditorInput ||
            input instanceof PdfEditorInput ||
            input instanceof MediaEditorInput ||
            input instanceof XlsxEditorInput
          ) ||
          joinPath(input.workingDir, input.filePath) !== resourceUri
        ) {
          continue;
        }

        if (input instanceof ImageEditorInput) {
          input.invalidateImageCache();
        } else if (input instanceof CsvEditorInput) {
          input.invalidatePreviewCache();
          const csvModel = input.model;
          if (type === 'unlink') {
            csvModel?.markUnavailable();
          } else {
            void csvModel?.handleExternalChange();
          }
        } else if (input instanceof OfficeEditorInput) {
          input.invalidatePreviewCache();
        } else if (input instanceof XlsxEditorInput) {
          if (type === 'unlink') input.model?.markUnavailable();
          else void input.model?.handleExternalChange();
        } else {
          input.invalidatePreview();
        }
      }
    }

    if (!(model instanceof TextEditorModel)) {
      return;
    }

    if (model instanceof GitTextEditorModel) {
      return;
    }

    if (type === 'unlink') {
      model.markUnavailable?.();
      return;
    }

    if (model.isUnavailable) {
      void model.reload();
      return;
    }

    if (model.isDirty) {
      model.markExternallyModified();
      return;
    }

    void model.reload();
  }
}
