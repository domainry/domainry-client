import { observable, runInAction } from 'mobx';

export interface CachedFilePreview<T> {
  readonly fullPath: string;
  readonly value: T;
}

export class FilePreviewCache<T> {
  private readonly cachedResourceState = observable.box<CachedFilePreview<T> | null>(null, {
    deep: false,
  });
  private readonly revisionState = observable.box(0);
  private generation = 0;
  private disposed = false;
  private pendingLoad: {
    fullPath: string;
    promise: Promise<CachedFilePreview<T> | null>;
  } | null = null;

  constructor(private readonly disposeValue?: (value: T) => void) {}

  get cachedResource(): CachedFilePreview<T> | null {
    return this.cachedResourceState.get();
  }

  get revision(): number {
    return this.revisionState.get();
  }

  async load(
    fullPath: string,
    loader: (isCurrent: () => boolean) => Promise<T | null>,
  ): Promise<CachedFilePreview<T> | null> {
    if (this.disposed) return null;

    const cachedResource = this.cachedResourceState.get();
    if (cachedResource?.fullPath === fullPath) {
      return cachedResource;
    }
    if (this.pendingLoad?.fullPath === fullPath) {
      return this.pendingLoad.promise;
    }
    if (cachedResource) {
      this.invalidate();
    }

    const generation = this.generation;
    const isCurrent = () => !this.disposed && generation === this.generation;
    const promise = (async () => {
      const value = await loader(isCurrent);
      if (value === null) return null;
      if (!isCurrent()) {
        this.disposeValue?.(value);
        return null;
      }

      const resource = { fullPath, value };
      runInAction(() => {
        this.cachedResourceState.set(resource);
      });
      return resource;
    })();

    this.pendingLoad = { fullPath, promise };
    try {
      return await promise;
    } finally {
      if (this.pendingLoad?.promise === promise) {
        this.pendingLoad = null;
      }
    }
  }

  invalidate(): void {
    this.generation++;
    this.pendingLoad = null;
    const cachedValue = this.cachedResourceState.get()?.value;
    runInAction(() => {
      this.cachedResourceState.set(null);
      this.revisionState.set(this.revisionState.get() + 1);
    });
    if (cachedValue !== undefined) {
      this.disposeValue?.(cachedValue);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.invalidate();
  }
}
