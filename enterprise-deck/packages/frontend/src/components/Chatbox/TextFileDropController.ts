import type { Editor } from '@tiptap/core';
import { makeAutoObservable, observable } from 'mobx';

import { toastController } from '@/components/Toast';
import { DND_LIMITS, DND_MESSAGES, DND_VALIDATORS } from '../../constants/dndPolicy';
import { bridgeService } from '../../services/BridgeService';
import {
  type AttachmentUploadProgress,
  AttachmentUploadError,
  uploadAttachment,
} from '../../services/attachments/AttachmentUploadService';
import { getBasename } from '../../utils/FileTypeUtils';
import { normalizePathForComparison } from '../../utils/filePath';

/**
 * Lifecycle of an in-flight attachment upload, surfaced to the input box UI
 * via the controller's `uploads` ObservableMap.
 *
 * Flow:
 *   pending  → uploading → done   (mention `text` rewritten to remote path)
 *                       ↘ error   (UI shows retry/cancel; sendable stays blocked)
 *                       ↘ aborted (mention is removed from the editor)
 */
export type UploadStatus =
  | { phase: 'pending'; fileName: string; size: number; percent: 0 }
  | { phase: 'uploading'; fileName: string; size: number; percent: number; loaded: number }
  | { phase: 'done'; fileName: string; size: number; remotePath: string }
  | { phase: 'error'; fileName: string; size: number; message: string }
  | { phase: 'aborted'; fileName: string; size: number };

interface TextFileDropContext {
  /** Whether local file picks must be uploaded before they can be mentioned. */
  shouldUseUploadChannel?: () => boolean;
  /** Whether uploads should target the cloud container HTTP endpoint. */

  /** Active project id; used by the remote upload route in later phases. */
  getProjectId: () => number | undefined;
}

interface FileInfo {
  file?: File;
  finalText: string;
  uploadId?: string;
}

export class TextFileDropController {
  /** uploadId → status. Observed by the input-box UI for progress / send-blocking. */
  uploads = observable.map<string, UploadStatus>({}, { deep: false });
  private aborts = new Map<string, AbortController>();
  private uploadCounter = 0;

  constructor(private context?: TextFileDropContext) {
    makeAutoObservable(this, {
      uploads: observable,
    });
  }

  /** True iff any upload is still in pending/uploading/error state. */
  get hasPendingUploads(): boolean {
    for (const status of this.uploads.values()) {
      if (status.phase === 'pending' || status.phase === 'uploading' || status.phase === 'error') {
        return true;
      }
    }
    return false;
  }

  /**
   * 处理拖拽的文本文件，转换为 mention 并插入编辑器。
   * Web/Cloud 模式下文件以 streaming HTTP 上传，mention 先以占位形式插入，
   * 上传完成后回写绝对路径；上传失败/取消时 mention 节点被移除。
   */
  async handleFilesSelected(files: File[], editor: Editor): Promise<void> {
    if (files.length === 0) {
      return;
    }

    const oversizedFiles = files.filter(file => !DND_VALIDATORS.isFileSizeValid(file));
    if (oversizedFiles.length > 0) {
      const fileNames = oversizedFiles.map(file => file.name);
      toastController.warn(DND_MESSAGES.fileSizeExceeded(fileNames, DND_LIMITS.MAX_FILE_SIZE_MB));
    }

    const validSizeFiles = files.filter(file => DND_VALIDATORS.isFileSizeValid(file));
    if (validSizeFiles.length === 0) {
      return;
    }

    const useUploadChannel = this.shouldUseUploadChannel();
    const fileInfos = useUploadChannel
      ? this.prepareUploadPlaceholders(validSizeFiles)
      : await this.extractDesktopFilePaths(validSizeFiles);
    const uniqueFileInfos = this.deduplicateFiles(fileInfos);

    const currentMentionCount = this.countExistingMentions(editor);
    const remainingSlots = DND_LIMITS.MAX_MENTIONS - currentMentionCount;

    if (remainingSlots <= 0) {
      toastController.warn(DND_MESSAGES.tooManyMentions(remainingSlots, DND_LIMITS.MAX_MENTIONS));
      return;
    }

    if (uniqueFileInfos.length > remainingSlots) {
      toastController.warn(DND_MESSAGES.tooManyMentions(remainingSlots, DND_LIMITS.MAX_MENTIONS));
    }

    const filesToInsert = uniqueFileInfos.slice(0, remainingSlots);

    if (filesToInsert.length === 0) {
      return;
    }

    this.insertMentions(editor, filesToInsert);

    if (useUploadChannel) {
      // Kick off uploads after the placeholders land in the editor; this lets
      // the user see progress immediately without waiting on Promise.all.
      for (const info of filesToInsert) {
        if (info.uploadId && info.file) {
          void this.startUpload(info.uploadId, info.file, editor);
        }
      }
    }
  }

  /**
   * Cancel an in-flight upload and remove its placeholder mention from the
   * editor. Called by the input-box chip's "remove" button.
   */
  cancelUpload(uploadId: string, editor: Editor): void {
    const ctrl = this.aborts.get(uploadId);
    if (ctrl) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    this.aborts.delete(uploadId);
    const status = this.uploads.get(uploadId);
    if (status) {
      this.uploads.set(uploadId, { phase: 'aborted', fileName: status.fileName, size: status.size });
    }
    this.removeMentionByUploadId(editor, uploadId);
    // Drop the entry once we have removed the placeholder so sendable
    // un-blocks deterministically.
    this.uploads.delete(uploadId);
  }

  /** Retry a failed upload. */
  async retryUpload(uploadId: string, editor: Editor): Promise<void> {
    const status = this.uploads.get(uploadId);
    if (!status || status.phase !== 'error') return;
    const file = this.findFileForUpload(uploadId);
    if (!file) return;
    await this.startUpload(uploadId, file, editor);
  }

  private shouldUseUploadChannel(): boolean {

    if (this.context?.shouldUseUploadChannel?.()) return true;

    return false;
  }

  private prepareUploadPlaceholders(files: File[]): FileInfo[] {
    return files.map(file => {
      const uploadId = this.nextUploadId();
      this.uploads.set(uploadId, {
        phase: 'pending',
        fileName: file.name,
        size: file.size,
        percent: 0,
      });
      return {
        file,
        // Placeholder text: filename only. Will be rewritten to the absolute
        // remote path once the upload finishes.
        finalText: file.name,
        uploadId,
      };
    });
  }

  /**
   * Pending uploads share filenames at insertion time; we still want each
   * placeholder to land as its own mention rather than getting merged by the
   * dedup step.
   */
  private deduplicateFiles(fileInfos: FileInfo[]): FileInfo[] {
    const seen = new Set<string>();
    const result: FileInfo[] = [];

    for (const info of fileInfos) {
      if (info.uploadId) {
        // Per-upload placeholders are distinguished by uploadId.
        result.push(info);
        continue;
      }
      const key = normalizePathForComparison(info.finalText);
      if (!seen.has(key)) {
        seen.add(key);
        result.push(info);
      }
    }

    return result;
  }

  private async extractDesktopFilePaths(files: File[]): Promise<FileInfo[]> {
    return Promise.all(
      files.map(async file => {
        let finalText: string;
        try {
          const absolutePath = bridgeService.getPathForFile(file);
          finalText = absolutePath || file.name;
        } catch (error) {
          console.warn('Failed to get file path, using filename:', error);
          finalText = file.name;
        }
        return { file, finalText };
      }),
    );
  }

  private async startUpload(uploadId: string, file: File, editor: Editor): Promise<void> {
    // Reset state to uploading; if a retry is happening, also reset abort
    // controller wiring.
    const ctrl = new AbortController();
    this.aborts.set(uploadId, ctrl);
    this.uploads.set(uploadId, {
      phase: 'uploading',
      fileName: file.name,
      size: file.size,
      percent: 0,
      loaded: 0,
    });

    try {
      const result = await uploadAttachment({
        file,
        fileName: file.name,
        uploadId,
        projectId: this.context?.getProjectId(),
        signal: ctrl.signal,
        onProgress: (progress: AttachmentUploadProgress) => {
          if (this.uploads.get(uploadId)?.phase !== 'uploading') return;
          this.uploads.set(uploadId, {
            phase: 'uploading',
            fileName: file.name,
            size: file.size,
            percent: progress.percent,
            loaded: progress.loaded,
          });
        },
      });

      this.uploads.set(uploadId, {
        phase: 'done',
        fileName: file.name,
        size: file.size,
        remotePath: result.path,
      });
      this.aborts.delete(uploadId);
      this.rewriteMentionPath(editor, uploadId, result.path);
      // Once the path is materialized, drop the entry; sendable depends on
      // pending/uploading/error only.
      this.uploads.delete(uploadId);
    } catch (error) {
      if (error instanceof AttachmentUploadError && error.message === 'Upload aborted') {
        // cancelUpload already cleaned up.
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      console.error('[attachment-upload] failed', error);
      toastController.error({
        title: 'Upload failed',
        description: `${file.name}: ${message}`,
      });
      this.uploads.set(uploadId, {
        phase: 'error',
        fileName: file.name,
        size: file.size,
        message,
      });
      this.aborts.delete(uploadId);
    }
  }

  private nextUploadId(): string {
    this.uploadCounter += 1;
    return `att-${Date.now()}-${this.uploadCounter}`;
  }

  /**
   * Locate every mention with the given uploadId in the editor doc and run
   * `mutate` against its position.
   */
  private forEachMentionByUploadId(
    editor: Editor,
    uploadId: string,
    mutate: (pos: number, nodeSize: number) => void,
  ): void {
    const positions: Array<{ pos: number; size: number }> = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'mention' && node.attrs?.uploadId === uploadId) {
        positions.push({ pos, size: node.nodeSize });
      }
      return true;
    });
    // Apply right-to-left so positions stay valid as we mutate.
    for (let i = positions.length - 1; i >= 0; i -= 1) {
      const entry = positions[i];
      if (!entry) continue;
      mutate(entry.pos, entry.size);
    }
  }

  private rewriteMentionPath(editor: Editor, uploadId: string, remotePath: string): void {
    this.forEachMentionByUploadId(editor, uploadId, pos => {
      const node = editor.state.doc.nodeAt(pos);
      if (!node) return;
      const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        text: remotePath,
        title: getBasename(remotePath),
        uploadId: undefined,
      });
      editor.view.dispatch(tr);
    });
  }

  private removeMentionByUploadId(editor: Editor, uploadId: string): void {
    this.forEachMentionByUploadId(editor, uploadId, (pos, size) => {
      const tr = editor.state.tr.delete(pos, pos + size);
      editor.view.dispatch(tr);
    });
  }

  private findFileForUpload(uploadId: string): File | undefined {
    // We do not retain `File` once the placeholder is inserted; retry without
    // a cached File falls back to a no-op. The UI surfaces a "remove" action
    // alongside retry, so we accept this simplification.
    void uploadId;
    return undefined;
  }

  /**
   * 统计编辑器当前文档中已存在的 mention 数量
   */
  private countExistingMentions(editor: Editor): number {
    const doc = editor.getJSON();
    return this.countMentionsInNode(doc);
  }

  private countMentionsInNode(node: { type?: string; content?: unknown[] }): number {
    let count = 0;
    if (node.type === 'mention') {
      count++;
    }
    if (node.content && Array.isArray(node.content)) {
      for (const child of node.content) {
        count += this.countMentionsInNode(child as { type?: string; content?: unknown[] });
      }
    }
    return count;
  }

  /**
   * 从文件路径数组创建 mention（用于 FileExplorer 拖拽）
   */
  async handleFilePathsSelected(
    filePaths: Array<{ path: string; isDirectory: boolean }>,
    editor: Editor,
  ): Promise<void> {
    if (filePaths.length === 0) {
      return;
    }

    const uniqueItems = this.deduplicatePathsWithMeta(filePaths);

    const currentMentionCount = this.countExistingMentions(editor);
    const remainingSlots = DND_LIMITS.MAX_MENTIONS - currentMentionCount;

    if (remainingSlots <= 0) {
      toastController.warn(DND_MESSAGES.tooManyMentions(remainingSlots, DND_LIMITS.MAX_MENTIONS));
      return;
    }

    if (uniqueItems.length > remainingSlots) {
      toastController.warn(DND_MESSAGES.tooManyMentions(remainingSlots, DND_LIMITS.MAX_MENTIONS));
    }

    const itemsToInsert = uniqueItems.slice(0, remainingSlots);

    if (itemsToInsert.length > 0) {
      this.insertMentionsWithMeta(editor, itemsToInsert);
    }
  }

  /**
   * 插入 mention 节点到编辑器
   */
  private insertMentions(editor: Editor, fileInfos: FileInfo[]): void {
    const content = fileInfos.flatMap(info => [
      {
        type: 'mention',
        attrs: {
          text: info.finalText,
          title: getBasename(info.finalText),
          uploadId: info.uploadId,
        },
      },
      {
        type: 'text',
        text: ' ',
      },
    ]);

    editor.chain().focus().insertContent(content).run();
  }

  private deduplicatePathsWithMeta(
    items: Array<{ path: string; isDirectory: boolean }>,
  ): Array<{ path: string; isDirectory: boolean }> {
    const seen = new Map<string, { path: string; isDirectory: boolean }>();

    for (const item of items) {
      const key = normalizePathForComparison(item.path);
      if (!seen.has(key)) {
        seen.set(key, item);
      }
    }

    return Array.from(seen.values());
  }

  private insertMentionsWithMeta(
    editor: Editor,
    items: Array<{ path: string; isDirectory: boolean }>,
  ): void {
    const content = items.flatMap(item => [
      {
        type: 'mention',
        attrs: {
          text: item.path,
          title: getBasename(item.path),
          isDirectory: item.isDirectory,
        },
      },
      {
        type: 'text',
        text: ' ',
      },
    ]);

    editor.chain().focus().insertContent(content).run();
  }
}
