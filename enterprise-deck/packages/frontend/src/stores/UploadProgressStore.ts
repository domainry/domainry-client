import { makeAutoObservable } from 'mobx';

export type UploadStage =
  | 'idle'
  | 'init'
  | 'pack_logs'
  | 'pack_config'
  | 'pack_git'
  | 'upload'
  | 'complete'
  | 'error';

class UploadProgressStore {
  isUploading = false;
  stage: UploadStage = 'idle';
  progress = 0;
  message = '';
  error = '';
  private cancelCallback: (() => void) | null = null;
  private resetTimerId: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  startUpload(cancelCallback?: () => void) {
    this.clearResetTimer();
    this.cancelCallback = cancelCallback || null;
    this.isUploading = true;
    this.stage = 'init';
    this.progress = 0;
    this.message = 'Starting…';
    this.error = '';
  }

  updateProgress(stage: UploadStage, progress: number, message: string) {
    this.stage = stage;
    this.progress = progress;
    this.message = message;
  }

  complete() {
    this.stage = 'complete';
    this.progress = 100;
    this.message = 'Upload completed';
    this.clearResetTimer();
    this.resetTimerId = setTimeout(() => {
      this.reset();
    }, 2000);
  }

  fail(error: string) {
    this.stage = 'error';
    this.error = error;
    this.message = 'Upload failed';
    this.clearResetTimer();
    this.resetTimerId = setTimeout(() => {
      this.reset();
    }, 5000);
  }

  cancel() {
    this.cancelCallback?.();
    this.reset();
  }

  reset() {
    this.clearResetTimer();
    this.cancelCallback = null;
    this.isUploading = false;
    this.stage = 'idle';
    this.progress = 0;
    this.message = '';
    this.error = '';
  }

  private clearResetTimer() {
    if (this.resetTimerId) {
      clearTimeout(this.resetTimerId);
      this.resetTimerId = null;
    }
  }
}

export const uploadProgressStore = new UploadProgressStore();
