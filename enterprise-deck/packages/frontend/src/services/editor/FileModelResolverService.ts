/**
 * FileModelResolverService - 按需加载未打开文件的 model
 *
 * 解决问题：
 * 当用户使用 F12 跳转到一个尚未打开的文件时，Monaco 需要创建对应的 model。
 * Monaco Standalone 没有 registerTextModelContentProvider，
 * 因此该服务提供 resolveModel 方法，由 Definition Provider 在返回结果前调用。
 *
 * 设计：
 * - 使用 AppController project collection 获取 projectId 和 transport
 * - 读取失败时创建带错误提示的 model，避免 "Model not found" 崩溃
 * - 正确管理 disposable，防止内存泄漏
 */

import * as monaco from 'monaco-editor';
import { appController } from '../../models/AppController';
import type { ModelTransport } from '../../models/modelTransport';
import type { ProjectModel } from '../../models/ProjectModel';
import { getLanguageFromFilePath } from '../../utils/fileLanguage';
import { ipcService } from '../IPCService';
import { monacoLspBridge } from '../lsp';
import { lspDiagnosticsService } from '../LspDiagnosticsService';

function findProjectContext(projectId?: number): { project?: ProjectModel; transport: ModelTransport } {
  if (projectId !== undefined) {
    const project =
      appController.getProject(projectId) ??
      appController.getProjectsBySource('cloud').find(candidate => candidate.id === projectId);
    return { project, transport: project?.transport ?? ipcService };
  }

  const project = appController.activeProject ?? undefined;
  return { project, transport: project?.transport ?? ipcService };
}

class FileModelResolverService {
  private modelDisposables = new Map<string, monaco.IDisposable>();

  /**
   * 确保指定 URI 的 model 存在，如果不存在则创建
   * @param uri Monaco URI
   * @param projectId 可选，指定项目 ID（不提供则使用 activeProject）
   * @returns model 或 null
   */
  async ensureModel(uri: monaco.Uri, projectId?: number): Promise<monaco.editor.ITextModel | null> {
    // 1. 检查 model 是否已存在
    const existingModel = monaco.editor.getModel(uri);
    if (existingModel) {
      return existingModel;
    }

    // 2. 从 URI 提取文件路径
    const filePath = uri.fsPath;
    // 3. 获取 projectId 和 source-aware transport
    const { project, transport } = findProjectContext(projectId);
    const resolvedProjectId = projectId ?? project?.id;
    if (resolvedProjectId === undefined) {
      console.warn(`[FileModelResolver] No project for: ${filePath}`);
      return this.createErrorModel(uri, 'No active project');
    }

    // 4. 读取文件内容
    let content: string;
    try {
      content = await transport.file.readFile(resolvedProjectId, filePath);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[FileModelResolver] Failed to read file: ${filePath}`, error);
      return this.createErrorModel(uri, `Failed to read file: ${errorMsg}`);
    }

    // 5. 创建 model
    const language = getLanguageFromFilePath(filePath);
    const model = monaco.editor.createModel(content, language, uri);

    // 6. 注册到 LSP Bridge
    const uriString = uri.toString();
    monacoLspBridge.registerFile(uriString, resolvedProjectId);

    // 7. 通知后端 LSP 文档已打开
    transport.lsp.documentOpened(resolvedProjectId, filePath, content).catch(err => {
      console.warn(`[FileModelResolver] Failed to notify LSP documentOpened:`, err);
    });

    // 8. Apply cached diagnostics if any (received before model was created)
    lspDiagnosticsService.applyDiagnosticsToModel(model);

    // 9. 监听 model 销毁，正确管理 disposable
    const disposeListener = model.onWillDispose(() => {
      monacoLspBridge.unregisterFile(uriString);
      transport.lsp.documentClosed(resolvedProjectId, filePath).catch(() => {});
      this.modelDisposables.delete(uriString);
    });

    this.modelDisposables.set(uriString, disposeListener);

    return model;
  }

  /**
   * 批量确保多个 URI 的 model 存在
   * @param uris URI 数组
   * @param projectId 可选，指定项目 ID
   */
  async ensureModels(uris: monaco.Uri[], projectId?: number): Promise<void> {
    const results = await Promise.all(
      uris.map(async uri => {
        const model = await this.ensureModel(uri, projectId);
        return { path: uri.fsPath, success: !!model };
      }),
    );

    const failed = results.filter(r => !r.success);
    if (failed.length > 0) {
      console.warn(
        '[FileModelResolverService] Some models failed to load:',
        failed.map(r => r.path),
      );
    }
  }

  /**
   * 创建一个显示错误信息的 model
   */
  private createErrorModel(resource: monaco.Uri, errorMessage: string): monaco.editor.ITextModel {
    const content = `// Error: ${errorMessage}\n// File: ${resource.fsPath}`;
    return monaco.editor.createModel(content, 'plaintext', resource);
  }

  dispose(): void {
    for (const disposable of this.modelDisposables.values()) {
      disposable.dispose();
    }
    this.modelDisposables.clear();
  }
}

export const fileModelResolver = new FileModelResolverService();
