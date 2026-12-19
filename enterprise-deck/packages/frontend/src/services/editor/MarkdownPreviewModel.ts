/**
 * MarkdownPreviewModel - Model for markdown preview input
 */

import { makeObservable, observable, computed } from 'mobx';
import { EditorModel } from './EditorModel';
import { isAbsolutePath, joinPathSegments } from '../../utils/filePath';
import { ipcService } from '../IPCService';
import type { MarkdownReadTransport } from './markdownSourceContext';

export interface IMarkdownPreviewModelOptions {
  projectId: number;
  workingDir: string;
  filePath?: string;
  content?: string;
  displayName?: string;
  transport?: MarkdownReadTransport;
}

export class MarkdownPreviewModel extends EditorModel {
  readonly projectId: number;
  readonly workingDir: string;
  readonly filePath?: string;
  readonly displayName?: string;
  private readonly fileTransport: MarkdownReadTransport['file'];

  private _markdown = '';

  constructor(options: IMarkdownPreviewModelOptions) {
    super();
    this.projectId = options.projectId;
    this.workingDir = options.workingDir;
    this.filePath = options.filePath;
    this.displayName = options.displayName;
    this.fileTransport = options.transport?.file ?? ipcService.file;

    if (options.content) {
      this._markdown = options.content;
    }

    makeObservable<this, '_markdown'>(this, {
      _markdown: observable,
      markdown: computed,
    });
  }

  get markdown(): string {
    return this._markdown;
  }

  override get readonly(): boolean {
    return true;
  }

  override async resolve(): Promise<void> {
    if (this.isResolved()) {
      return;
    }

    if (this.filePath) {
      try {
        const fullPath = isAbsolutePath(this.filePath)
          ? this.filePath
          : joinPathSegments(this.workingDir, this.filePath);
        const content = await this.fileTransport.readFile(this.projectId, fullPath);
        this._markdown = content;
      } catch (error) {
        console.warn('Failed to load markdown file:', error);
        this._markdown = '';
      }
    }

    await super.resolve();
  }
}
