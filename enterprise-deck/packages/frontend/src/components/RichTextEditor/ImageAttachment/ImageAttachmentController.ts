import { ObservableMap, makeAutoObservable, observable, runInAction, toJS } from 'mobx';
import { nanoid } from 'nanoid';
import type { AttachedImage } from '@verdent/app-shared-ui';

import {
  DND_LIMITS,
  DND_MESSAGES,
  DND_VALIDATORS,
  SUPPORTED_IMAGE_TYPES,
  SUPPORTED_VIDEO_TYPES,
  isVideoAttachmentType,
} from '../../../constants/dndPolicy';
import { appController } from '../../../models/AppController';
import type { ModelTransport } from '../../../models/modelTransport';
import { ipcService } from '../../../services/IPCService';
import {
  AttachmentUploadError,
  uploadAttachment,
} from '../../../services/attachments/AttachmentUploadService';
import { toastController } from '@/components/Toast';
import { compressImage } from '@/utils/imageCompression';

export type { AttachedImage };

export type ImageRestoreTransport = {
  sessions: Pick<ModelTransport['sessions'], 'getImageFilesFromPaths'>;
};

// Normalize a buffer value that may come through multiple transports:
// - Electron IPC structured clone preserves Buffer/Uint8Array
// - Web tRPC ships bytes as a base64 string (superjson cannot round-trip
//   Node Buffer through the browser)
// - Some paths may hand us an ArrayBuffer or a plain number[]
function toUint8Array(raw: unknown): Uint8Array | null {
  if (!raw) {
    return null;
  }
  if (raw instanceof Uint8Array) {
    return raw;
  }
  if (raw instanceof ArrayBuffer) {
    return new Uint8Array(raw);
  }
  if (Array.isArray(raw)) {
    return isByteArray(raw) ? new Uint8Array(raw) : null;
  }
  if (typeof raw === 'string') {
    return base64ToUint8Array(raw);
  }
  if (typeof raw === 'object') {
    const candidate = raw as { type?: unknown; data?: unknown };
    if (candidate.type === 'Buffer' && Array.isArray(candidate.data)) {
      return isByteArray(candidate.data) ? new Uint8Array(candidate.data) : null;
    }
  }
  return null;
}

function isByteArray(arr: unknown[]): arr is number[] {
  return arr.every(v => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 255);
}

function base64ToUint8Array(base64: string): Uint8Array | null {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (error) {
    console.error('Failed to decode base64 image payload:', error);
    return null;
  }
}

export class ImageAttachmentController {
  attachedImages: AttachedImage[] = [];
  loading = false;
  // Observable per-id compression progress (0-100). Presence of an entry
  // indicates the image is still being compressed.
  compressionProgress: ObservableMap<string, number> = observable.map();
  // AbortController per in-flight compression so removeImage / clearImages
  // can cancel the work and free CPU/memory immediately.
  private compressionAborts: Map<string, AbortController> = new Map();
  // Observable per-id upload progress (0-100) for web/remote modes. Presence
  // means the image has finished compression but its final byte transfer to
  // fullserver is still in flight; sending is gated until the
  // entry clears (see `ChatboxController.sendable`).
  uploadProgress: ObservableMap<string, number> = observable.map();
  private removedImages: AttachedImage[] = [];
  private canRestoreRemovedImage = false;
  private uploadAborts = new Map<string, AbortController>();
  private uploadContext?: {
    shouldUseUploadChannel?: () => boolean;

    getProjectId: () => number | undefined;
  };
  readonly maxSize: number = DND_LIMITS.MAX_FILE_SIZE_BYTES;
  readonly maxCount: number = DND_LIMITS.MAX_IMAGES;
  readonly skipGifCompression: boolean;
  /** Opt-in video attachments (Feedback only); chat input stays image-only. */
  readonly allowVideo: boolean;

  /** MIME types `handleFilesSelected` accepts, also used to build `accept`. */
  get acceptedFileTypes(): readonly string[] {
    return this.allowVideo
      ? [...SUPPORTED_IMAGE_TYPES, ...SUPPORTED_VIDEO_TYPES]
      : SUPPORTED_IMAGE_TYPES;
  }

  get isEmpty() {
    return this.attachedImages.length === 0;
  }

  isCompressing(id: string): boolean {
    return this.compressionProgress.has(id);
  }

  getCompressionProgress(id: string): number | undefined {
    return this.compressionProgress.get(id);
  }

  isUploading(id: string): boolean {
    return this.uploadProgress.has(id);
  }

  getUploadProgress(id: string): number | undefined {
    return this.uploadProgress.get(id);
  }

  /**
   * True when any attached image is still compressing or uploading. Mirrors
   * `TextFileDropController.hasPendingUploads` so `ChatboxController.sendable`
   * can apply a single uniform guard before sending.
   */
  get hasPendingUploads(): boolean {
    return this.uploadProgress.size > 0;
  }

  setUploadContext(context: {
    shouldUseUploadChannel?: () => boolean;

    getProjectId: () => number | undefined;
  }): void {
    this.uploadContext = context;
  }

  private shouldUploadToServer(): boolean {

    if (this.uploadContext?.shouldUseUploadChannel?.()) return true;

    return false;
  }

  /**
   * Only local Desktop paths can be rendered through `verdent-preview://`.
   * Container-backed Desktop Cloud images must wait until
   * restore produces a renderer-owned blob URL.
   */
  get canUseLocalPathPreview(): boolean {
    return this.restoreTransport === ipcService;
  }

  private restoreTransport: ImageRestoreTransport;

  constructor(options?: {
    skipGifCompression?: boolean;
    allowVideo?: boolean;
    restoreTransport?: ImageRestoreTransport;
  }) {
    this.skipGifCompression = options?.skipGifCompression ?? false;
    this.allowVideo = options?.allowVideo ?? false;
    this.restoreTransport = options?.restoreTransport ?? ipcService;
    makeAutoObservable<this, 'restoreTransport'>(this, {
      attachedImages: observable.shallow,
      restoreTransport: false,
    });
  }

  getAttachedImages(): AttachedImage[] {
    return toJS(this.attachedImages);
  }

  addImage(image: AttachedImage): void {
    this.attachedImages = [...this.attachedImages, image];
  }

  setImages(images: AttachedImage[]): void {
    // Resume background compression for images that were still pending when
    // the previous controller was torn down (e.g. cacheKey switch while a
    // large image was compressing). Without this, `compressionProgress`
    // would be empty and `sendable` would flip to true with the original
    // uncompressed file still attached.
    const pending: AttachedImage[] = [];
    const normalized = images.map(img => {
      if (!img.pendingCompression || !img.file) return img;
      const { pendingCompression: _drop, ...rest } = img;
      pending.push(rest);
      return rest;
    });
    this.attachedImages = normalized;
    if (pending.length > 0) {
      runInAction(() => {
        for (const img of pending) {
          this.compressionProgress.set(img.id, 0);
        }
      });
      void this.compressInBackground(pending);
    }
  }

  // 从用户消息中恢复图片，优先使用显式 projectId，避免只读回显依赖全局激活项目
  async restoreImagesFromPath(images: AttachedImage[], projectId?: number): Promise<void> {
    const resolvedId = projectId ?? appController.activeProject?.id;

    const paths = images.map(img => img.urlPath || '');
    this.attachedImages = images.map(img => ({
      ...img,
      urlPath: img.urlPath,
      file: undefined,
    }));
    this.setLoading(true);
    try {
      // blob: URLs cannot be read by the main process; resolve them directly in
      // the renderer via fetch so we get a real File object for display.
      const blobResolved = await Promise.all(
        images.map(async (img): Promise<File | undefined> => {
          if (img.urlPath?.startsWith('blob:') || img.urlPath?.startsWith('data:image/')) {
            try {
              const response = await fetch(img.urlPath);
              const blob = await response.blob();
              return new File([blob], img.name, { type: img.type || blob.type });
            } catch {
              return undefined;
            }
          }
          return undefined;
        }),
      );

      const hasBlobFiles = blobResolved.some(f => f != null);
      if (hasBlobFiles) {
        runInAction(() => {
          this.attachedImages = this.attachedImages.map((img, index) => {
            const file = blobResolved[index];
            if (file) return { ...img, file };
            return img;
          });
        });
      }

      // For non-blob paths, read through the owning project's transport.
      // Desktop Cloud paths belong to the container and must not fall back to
      // local Electron IPC, while local projects retain the IPC default.
      const diskPaths = paths.filter(p => p && !p.startsWith('blob:') && !p.startsWith('data:image/'));
      if (diskPaths.length > 0) {
        const resolvedProjectId = projectId ?? appController.activeProject?.id;
        if (!resolvedProjectId) return;
        const fileResults = await this.restoreTransport.sessions.getImageFilesFromPaths(
          resolvedProjectId,
          paths.map(p => (p.startsWith('blob:') || p.startsWith('data:image/') ? '' : p)),
        );
        runInAction(() => {
          this.attachedImages = this.attachedImages.map((img, index) => {
            if (blobResolved[index]) return img;
            const fileData = fileResults[index];
            const bytes = toUint8Array(fileData?.buffer);
            if (bytes && bytes.byteLength > 0) {
              const blobBytes = new Uint8Array(bytes.byteLength);
              blobBytes.set(bytes);
              const file = new File([blobBytes], img.name, { type: img.type });
              return { ...img, file };
            }
            return img;
          });
        });
      }
    } catch (error) {
      console.error('[ImageRestore:error] Failed to restore images:', error);
    } finally {
      this.setLoading(false);
    }
  }

  removeImage = (id: string): void => {
    const removedImage = this.attachedImages.find(img => img.id === id);
    const wasCompressing = this.compressionProgress.has(id);
    if (removedImage) {
      this.removedImages.push(wasCompressing ? { ...removedImage, pendingCompression: true } : removedImage);
      this.canRestoreRemovedImage = true;
    }
    this.attachedImages = this.attachedImages.filter(img => img.id !== id);
    this.cancelCompression(id);
    const ctrl = this.uploadAborts.get(id);
    if (ctrl) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
      this.uploadAborts.delete(id);
    }
    this.uploadProgress.delete(id);
  };

  removeLastImageAttachment = (): boolean => {
    const lastImage = this.attachedImages.at(-1);
    if (!lastImage) return false;
    this.removeImage(lastImage.id);
    return true;
  };

  restoreLastRemovedImage = (): boolean => {
    if (!this.canRestoreRemovedImage) return false;
    const image = this.removedImages.pop();
    this.canRestoreRemovedImage = false;
    if (!image) return false;
    this.setImages([...this.attachedImages, image]);
    return true;
  };

  invalidateRemovedImageRestore(): void {
    this.canRestoreRemovedImage = false;
  }

  clearImages(): void {
    for (const ctrl of this.uploadAborts.values()) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    this.uploadAborts.clear();
    this.removedImages = [];
    this.canRestoreRemovedImage = false;
    this.attachedImages = [];
    this.uploadProgress.clear();
    for (const id of Array.from(this.compressionAborts.keys())) {
      this.cancelCompression(id);
    }
  }

  private cancelCompression(id: string): void {
    const ac = this.compressionAborts.get(id);
    if (ac) {
      ac.abort();
      this.compressionAborts.delete(id);
    }
    this.compressionProgress.delete(id);
  }

  private setLoading(loading: boolean): void {
    this.loading = loading;
  }

  async handleFilesSelected(files: File[]): Promise<void> {
    const accepted = this.acceptedFileTypes;
    const supportedFiles = files.filter(file => accepted.includes(file.type));
    const unsupportedFiles = files.filter(file => !accepted.includes(file.type));

    if (unsupportedFiles.length > 0) {
      const extensions = unsupportedFiles.map(file => {
        const lastDotIndex = file.name.lastIndexOf('.');
        return lastDotIndex !== -1 ? file.name.substring(lastDotIndex) : file.name;
      });
      toastController.warn(DND_MESSAGES.unsupportedFileFormat(extensions));
    }

    // No supported attachment was selected.
    if (supportedFiles.length === 0) {
      return;
    }

    const currentCount = this.attachedImages.length;
    const availableSlots = this.maxCount - currentCount;

    if (availableSlots <= 0) {
      toastController.warn(DND_MESSAGES.tooManyImages(availableSlots, this.maxCount));
      return;
    }

    let filesToProcess = supportedFiles;
    if (supportedFiles.length > availableSlots) {
      toastController.warn(DND_MESSAGES.tooManyImages(availableSlots, this.maxCount));
      filesToProcess = supportedFiles.slice(0, availableSlots);
    }

    // Optimistically insert the originals so the user sees thumbnails
    // immediately. Compression runs in the background and replaces the file
    // (and validates size) once it finishes.
    const optimistic = await Promise.all(filesToProcess.map(file => this.processFile(file)));
    runInAction(() => {
      optimistic.forEach(img => {
        this.attachedImages = [...this.attachedImages, img];
        this.compressionProgress.set(img.id, 0);
      });
    });

    void this.compressInBackground(optimistic);
  }

  private async compressInBackground(items: AttachedImage[]): Promise<void> {
    await Promise.all(
      items.map(async item => {
        if (!item.file) {
          this.compressionProgress.delete(item.id);
          return;
        }
        if (isVideoAttachmentType(item.file.type)) {
          this.finalizeVideoAttachment(item.id, item.file);
          return;
        }
        const ac = new AbortController();
        this.compressionAborts.set(item.id, ac);
        let compressed: File;
        try {
          compressed = await compressImage(
            item.file,
            this.skipGifCompression,
            percent => {
              // Throttle inside mobx via runInAction; clamp to <100 so the
              // bar never reaches the end before the swap actually happens.
              const clamped = Math.max(0, Math.min(99, Math.round(percent)));
              runInAction(() => {
                if (this.compressionProgress.has(item.id)) {
                  this.compressionProgress.set(item.id, clamped);
                }
              });
            },
            ac.signal,
          );
        } catch (err) {
          if (ac.signal.aborted) {
            // Cancelled via removeImage / clearImages — state already cleaned
            // up by cancelCompression; just bail.
            return;
          }
          compressed = item.file;
        } finally {
          if (this.compressionAborts.get(item.id) === ac) {
            this.compressionAborts.delete(item.id);
          }
        }

        // The image may have been removed while compression was running.
        const stillPresent = this.attachedImages.find(img => img.id === item.id);
        if (!stillPresent) {
          this.compressionProgress.delete(item.id);
          return;
        }

        if (!DND_VALIDATORS.isFileSizeValid(compressed)) {
          toastController.warn(
            DND_MESSAGES.fileSizeExceeded([compressed.name], DND_LIMITS.MAX_FILE_SIZE_MB),
          );
          runInAction(() => {
            this.attachedImages = this.attachedImages.filter(img => img.id !== item.id);
            this.compressionProgress.delete(item.id);
          });
          return;
        }

        runInAction(() => {
          if (compressed !== item.file) {
            this.attachedImages = this.attachedImages.map(img =>
              img.id === item.id
                ? { ...img, file: compressed, size: compressed.size, type: compressed.type }
                : img,
            );
          }
          this.compressionProgress.delete(item.id);
        });

        // After compression, kick off the byte transfer to fullserver
        // tRPC so the image lands at a path the agent can read by URL. This
        // keeps the user's send action snappy: by the time they hit Enter the
        // upload is usually finished, and `sendable` blocks otherwise.
        if (this.shouldUploadToServer()) {
          await this.uploadInBackground(item.id, compressed);
        }
      }),
    );
  }

  private finalizeVideoAttachment(id: string, file: File): void {
    const oversized = !DND_VALIDATORS.isFileSizeValid(file);
    runInAction(() => {
      this.compressionProgress.delete(id);
      if (oversized) {
        this.attachedImages = this.attachedImages.filter(img => img.id !== id);
      }
    });
    if (oversized) {
      toastController.warn(DND_MESSAGES.fileSizeExceeded([file.name], DND_LIMITS.MAX_FILE_SIZE_MB));
    }
  }

  /**
   * Stream the compressed image to the attachment upload endpoint and write
   * the resolved absolute path back to `urlPath`. `SessionModel.sendMessage`
   * already prefers `urlPath` over the in-memory buffer, so once this resolves
   * the send pipeline will skip the base64 round-trip entirely.
   */
  private async uploadInBackground(id: string, file: File): Promise<void> {
    const ctrl = new AbortController();
    this.uploadAborts.set(id, ctrl);
    runInAction(() => {
      this.uploadProgress.set(id, 0);
    });
    try {
      const result = await uploadAttachment({
        file,
        fileName: file.name,
        projectId: this.uploadContext?.getProjectId(),
        signal: ctrl.signal,
        onProgress: ({ percent }) => {
          if (!this.uploadProgress.has(id)) return;
          // Clamp <100 so the UI never reaches the end before the swap below.
          const clamped = Math.max(0, Math.min(99, percent));
          runInAction(() => {
            this.uploadProgress.set(id, clamped);
          });
        },
      });
      runInAction(() => {
        this.attachedImages = this.attachedImages.map(img =>
          img.id === id ? { ...img, urlPath: result.path } : img,
        );
        this.uploadProgress.delete(id);
        this.uploadAborts.delete(id);
      });
    } catch (error) {
      if (error instanceof AttachmentUploadError && error.message === 'Upload aborted') {
        // removeImage / clearImages already cleaned up.
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      console.error('[image-upload] failed', error);
      toastController.error({
        title: 'Image upload failed',
        description: `${file.name}: ${message}`,
      });
      runInAction(() => {
        // Drop the failed image so sendable un-blocks; the user can re-attach.
        this.attachedImages = this.attachedImages.filter(img => img.id !== id);
        this.uploadProgress.delete(id);
        this.uploadAborts.delete(id);
      });
    }
  }

  private async processFile(file: File): Promise<AttachedImage> {
    return {
      id: `img_${nanoid()}`,
      name: file.name,
      urlPath: undefined,
      file,
      size: file.size,
      type: file.type,
    };
  }
}
