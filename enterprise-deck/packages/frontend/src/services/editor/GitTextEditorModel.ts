/**
 * GitTextEditorModel - Git 虚拟文档的 Model
 * 参考 VSCode 的 SCM (Source Control Management) 设计
 *
 * 通过虚拟 URI 表示 Git 历史状态：
 * - git:HEAD:ws1:file.ts       → HEAD version
 * - git:INDEX:ws1:file.ts      → Staged version
 * - git:<sha>~1:ws1:file.ts    → Previous revision
 */

import { runInAction } from 'mobx';
import { TextEditorModel } from './TextEditorModel';
import type { ITextEditorModelOptions } from './TextEditorModel';
import { toPosixPath } from '../../platform/common/path';
import { isBinaryExtension } from '@verdent/shared/utils';
import type { ModelTransport } from '../../models/modelTransport';
import { resolveEditorModelTransport } from './editorTransport';

export interface IGitTextEditorModelOptions extends ITextEditorModelOptions {
  gitRef: string; // HEAD | INDEX | <commit-sha> | <commit-sha>~1 ...
  workspaceId: string;
}

export class GitTextEditorModel extends TextEditorModel {
  readonly gitRef: string;
  readonly workspaceId: string;
  private readonly gitTransport: ModelTransport['git'];

  constructor(options: IGitTextEditorModelOptions) {
    super(options);
    this.gitRef = options.gitRef;
    this.workspaceId = options.workspaceId;
    this.gitTransport = resolveEditorModelTransport(options.transport).git;
  }

  /**
   * 重写 resolve - 从 Git 历史加载内容
   */
  override async resolve(): Promise<void> {
    if (this.isResolved()) {
      return;
    }

    try {
      // 规范化路径：转换为 POSIX 格式并移除前导斜杠
      // git show 需要相对路径，格式如 "path/to/file" 而不是 "/path/to/file"
      const normalizedPath = toPosixPath(this.filePath).replace(/^\/+/, '');

      // 验证路径不为空
      if (!normalizedPath || normalizedPath.trim() === '') {
        throw new Error(`Invalid file path: "${this.filePath}"`);
      }

      // 提前检测二进制文件，跳过内容读取
      if (isBinaryExtension(normalizedPath)) {
        runInAction(() => {
          this.isBinaryState.set(true);
          this.contentState.set('');
          this.originalContentState.set('');
          this.versionIdState.set(1);
          this.unavailableState.set(false);
        });
        this.markResolved();
        return;
      }

      // 使用 git show 获取历史版本内容
      // 使用 ./ 前缀确保路径相对于当前工作目录 (workingDir)，
      // 解决当 Workspace 是仓库子目录时 git show 无法找到文件的问题
      const refPath = normalizedPath.startsWith('./') ? normalizedPath : `./${normalizedPath}`;
      let ref: string;

      if (this.gitRef === 'INDEX') {
        ref = `:${refPath}`;
      } else {
        ref = `${this.gitRef}:${refPath}`;
      }
      // 直接用 this.workingDir（git repo 路径）调 IPC，确保子 repo 正确
      const content = await this.gitTransport.show(this.projectId, this.workingDir, ref);

      runInAction(() => {
        this.contentState.set(content);
        this.originalContentState.set(content);
        this.versionIdState.set(this.versionIdState.get() + 1);
        this.unavailableState.set(false);
      });
    } catch (error) {
      console.warn('[GitTextEditorModel] Failed to load git content:', {
        resource: this.resource,
        gitRef: this.gitRef,
        filePath: this.filePath,
        error,
      });
      runInAction(() => {
        this.contentState.set('');
        this.originalContentState.set('');
        this.unavailableState.set(true);
      });
    }

    // 标记为已解析（不调用 super.resolve() 避免从文件系统读取虚拟文档）
    this.markResolved();
  }

  /**
   * 重写 save - Git 虚拟文档不可保存
   */
  override async save(): Promise<void> {
    throw new Error('Cannot save Git virtual document');
  }

  /**
   * 重写 reload - 重新从 Git 加载内容
   */
  override async reload(): Promise<void> {
    // 重置状态并重新加载
    this.resetResolved();
    await this.resolve();
  }

  /**
   * 重写 isDirty - Git 虚拟文档不会 dirty
   */
  override get isDirty(): boolean {
    return false;
  }

  /**
   * 重写 readonly - Git 历史版本始终只读
   */
  override get readonly(): boolean {
    return true;
  }
}
