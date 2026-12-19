/**
 * ImageEditorInput - 图片编辑器输入
 * 支持 PNG/JPG/JPEG/GIF/SVG/WebP/BMP/ICO 等格式
 */

import { makeObservable, observable } from 'mobx';
import type { ModelTransport } from '../../models/modelTransport';
import { basename } from '../../platform/common/path';
import { EditorInput, EditorInputCapabilities, Verbosity } from './EditorInput';
import type { EditorModelCache } from './EditorModelCache';
import { resolveFileTransport } from './editorTransport';
import { type CachedFilePreview, FilePreviewCache } from './FilePreviewCache';
import { ImageEditorModel } from './ImageEditorModel';

export interface IImageEditorInputOptions {
  filePath: string;
  workingDir: string;
  projectId: number;
  modelCache?: EditorModelCache; // 保持接口一致性（图片不使用模型缓存）
  transport?: Pick<ModelTransport, 'file'>;
}

export interface IUntypedImageEditorInput {
  readonly resource: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly typeId: string;
}

interface CachedImageValue {
  readonly url: string;
  readonly image: HTMLImageElement;
}

export type CachedImageResource = CachedFilePreview<CachedImageValue>;

function getImageMimeType(filePath: string): string {
  const extension = filePath.split('.').pop()?.toLowerCase() || '';
  const mimeMap: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    bmp: 'image/bmp',
    ico: 'image/x-icon',
  };
  return mimeMap[extension] || 'application/octet-stream';
}

function decodeImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to decode image'));
    image.src = url;
  });
}

export class ImageEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.imageEditorInput';

  readonly filePath: string;
  readonly workingDir: string;
  readonly projectId: number;
  readonly fileTransport: Pick<ModelTransport, 'file'>['file'];

  private _model: ImageEditorModel | null = null;
  private readonly imageCache = new FilePreviewCache<CachedImageValue>(value => {
    URL.revokeObjectURL(value.url);
  });

  constructor(options: IImageEditorInputOptions) {
    super();
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.projectId = options.projectId;
    this.fileTransport = resolveFileTransport(options.transport).file;

    makeObservable<this, '_model'>(this, {
      _model: observable,
    });
  }

  override get typeId(): string {
    return ImageEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  get model(): ImageEditorModel | null {
    return this._model;
  }

  get cachedImageResource(): CachedImageResource | null {
    return this.imageCache.cachedResource;
  }

  get imageCacheRevision(): number {
    return this.imageCache.revision;
  }

  async loadImageResource(fullPath: string): Promise<CachedImageResource | null> {
    return this.imageCache.load(fullPath, async isCurrent => {
      const buffer = await this.fileTransport.readFileBuffer(this.projectId, fullPath);
      if (!isCurrent()) return null;

      const blob = new Blob([new Uint8Array(buffer)], { type: getImageMimeType(this.filePath) });
      const url = URL.createObjectURL(blob);
      try {
        const image = await decodeImage(url);
        if (!isCurrent()) {
          URL.revokeObjectURL(url);
          return null;
        }
        return { url, image };
      } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
      }
    });
  }

  invalidateImageCache(): void {
    this.imageCache.invalidate();
  }

  override getName(): string {
    return basename(this.filePath) || this.filePath;
  }

  override getDescription(verbosity?: Verbosity): string | undefined {
    if (verbosity === Verbosity.SHORT) {
      return undefined;
    }
    return this.filePath;
  }

  override matches(otherInput: EditorInput): boolean {
    if (otherInput === this) {
      return true;
    }

    if (!(otherInput instanceof ImageEditorInput)) {
      return false;
    }

    return (
      otherInput.filePath === this.filePath &&
      otherInput.workingDir === this.workingDir &&
      otherInput.projectId === this.projectId &&
      otherInput.fileTransport === this.fileTransport
    );
  }

  override async resolve(): Promise<ImageEditorModel> {
    if (!this._model) {
      this._model = new ImageEditorModel({
        resource: `${this.workingDir}/${this.filePath}`,
        projectId: this.projectId,
        filePath: this.filePath,
        workingDir: this.workingDir,
      });
    }

    return this._model;
  }

  override toUntyped(): IUntypedImageEditorInput {
    return {
      resource: `${this.workingDir}/${this.filePath}`,
      workingDir: this.workingDir,
      projectId: this.projectId,
      typeId: ImageEditorInput.ID,
    };
  }

  override dispose(): void {
    this.imageCache.dispose();
    super.dispose();
  }
}
