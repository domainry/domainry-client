import type { IWorkbookData } from '@univerjs/core';
import { extname } from '../../platform/common/path';
import { action, computed, makeObservable, observable, runInAction } from 'mobx';
import type { ModelTransport } from '../../models/modelTransport';
import { EditorModel } from './EditorModel';
import type { SaveConflictError } from './TextEditorModel';
import {
  bytesToBase64,
  decodeXlsx,
  encodeXlsx,
  workbookFingerprint,
  type XlsxLossyReason,
  type XlsxSaveMode,
} from './xlsxCodec';

export interface IXlsxEditorModelOptions {
  resource: string;
  projectId: number;
  filePath: string;
  fullPath: string;
  transport: Pick<ModelTransport, 'file'>;
  initialSnapshot?: IWorkbookData;
}

export class XlsxEditorModel extends EditorModel {
  readonly resource: string;
  readonly projectId: number;
  readonly filePath: string;
  readonly fullPath: string;

  private readonly transport: Pick<ModelTransport, 'file'>;
  private snapshotState: IWorkbookData | null;
  private savedFingerprintState = '';
  private saveModeState: XlsxSaveMode = 'in-place';
  private lossyReasonsState: XlsxLossyReason[] = [];
  private parseWarningsState: string[] = [];
  private pendingEditState = false;
  private lastModifiedTime = 0;
  private saveInProgress = false;
  private externalCheckQueued = false;
  private externalChangesState = false;

  constructor(options: IXlsxEditorModelOptions) {
    super();
    this.resource = options.resource;
    this.projectId = options.projectId;
    this.filePath = options.filePath;
    this.fullPath = options.fullPath;
    this.transport = options.transport;
    this.snapshotState = options.initialSnapshot ?? null;
    if (options.initialSnapshot) {
      this.savedFingerprintState = workbookFingerprint(options.initialSnapshot);
      this.markResolved();
    }

    makeObservable<
      this,
      | 'externalChangesState'
      | 'lossyReasonsState'
      | 'parseWarningsState'
      | 'pendingEditState'
      | 'savedFingerprintState'
      | 'saveModeState'
      | 'snapshotState'
    >(this, {
      externalChangesState: observable,
      lossyReasonsState: observable.ref,
      parseWarningsState: observable.ref,
      pendingEditState: observable,
      savedFingerprintState: observable,
      saveModeState: observable,
      snapshotState: observable.ref,
      snapshot: computed,
      saveMode: computed,
      lossyReasons: computed,
      parseWarnings: computed,
      requiresSaveAsCopy: computed,
      isDirty: computed,
      hasExternalChanges: computed,
      updateSnapshot: action,
      acceptInitializedSnapshot: action,
      markPendingEdit: action,
      clearPendingEdit: action,
    });
  }

  get snapshot(): IWorkbookData | null {
    return this.snapshotState;
  }

  get saveMode(): XlsxSaveMode {
    return this.saveModeState;
  }

  get lossyReasons(): XlsxLossyReason[] {
    return this.lossyReasonsState;
  }

  get parseWarnings(): string[] {
    return this.parseWarningsState;
  }

  get requiresSaveAsCopy(): boolean {
    return this.saveModeState === 'copy-only';
  }

  get isDirty(): boolean {
    if (!this.snapshotState) return this.pendingEditState;
    return (
      this.pendingEditState ||
      workbookFingerprint(this.snapshotState) !== this.savedFingerprintState
    );
  }

  get hasExternalChanges(): boolean {
    return this.externalChangesState;
  }

  updateSnapshot(snapshot: IWorkbookData): void {
    this.snapshotState = snapshot;
  }

  acceptInitializedSnapshot(snapshot: IWorkbookData): void {
    if (this.pendingEditState) return;
    this.snapshotState = snapshot;
    this.savedFingerprintState = workbookFingerprint(snapshot);
  }

  markPendingEdit(): void {
    this.pendingEditState = true;
  }

  clearPendingEdit(): void {
    this.pendingEditState = false;
  }

  override async resolve(): Promise<void> {
    if (this.isResolved()) return;
    if (!this.snapshotState) {
      await this.loadFromDisk();
    } else if (this.lastModifiedTime === 0) {
      const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
      runInAction(() => {
        this.lastModifiedTime = stat?.mtime ?? Date.now();
      });
    }
    this.markResolved();
  }

  async reload(): Promise<void> {
    await this.loadFromDisk();
  }

  async save(): Promise<void> {
    if (!this.snapshotState || !this.isDirty) return;
    if (this.requiresSaveAsCopy) {
      throw new Error('This workbook must be saved as a copy.');
    }
    const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
    if (
      this.externalChangesState ||
      (stat && this.lastModifiedTime > 0 && stat.mtime > this.lastModifiedTime)
    ) {
      const error = new Error('File has been modified externally.') as SaveConflictError;
      error.conflictType = 'external-modification';
      error.currentMtime = stat?.mtime ?? 0;
      error.expectedMtime = this.lastModifiedTime;
      throw error;
    }
    await this.writeSnapshot(this.fullPath);
    const savedStat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
    runInAction(() => {
      if (!this.snapshotState) return;
      this.savedFingerprintState = workbookFingerprint(this.snapshotState);
      this.pendingEditState = false;
      this.lastModifiedTime = savedStat?.mtime ?? Date.now();
      this.externalChangesState = false;
    });
  }

  async forceSave(): Promise<void> {
    if (this.requiresSaveAsCopy) {
      throw new Error('This workbook must be saved as a copy.');
    }
    if (!this.snapshotState) return;
    await this.writeSnapshot(this.fullPath);
    await this.markSaved();
  }

  async saveCopy(targetPath: string): Promise<void> {
    if (!this.snapshotState) return;
    await this.writeSnapshot(targetPath);
  }

  clearExternalModifiedMark(): void {
    this.externalChangesState = false;
  }

  async markSaved(): Promise<void> {
    if (!this.snapshotState) return;
    const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
    runInAction(() => {
      if (!this.snapshotState) return;
      this.savedFingerprintState = workbookFingerprint(this.snapshotState);
      this.pendingEditState = false;
      this.externalChangesState = false;
      this.lastModifiedTime = stat?.mtime ?? Date.now();
    });
  }

  async handleExternalChange(): Promise<void> {
    if (this.saveInProgress) {
      this.externalCheckQueued = true;
      return;
    }
    const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
    if (stat?.mtime === this.lastModifiedTime) return;
    if (this.isDirty) {
      runInAction(() => {
        this.externalChangesState = true;
      });
      return;
    }
    await this.reload();
  }

  markUnavailable(): void {
    this.externalChangesState = true;
  }

  private async loadFromDisk(): Promise<void> {
    const buffer = await this.transport.file.readFileBuffer(this.projectId, this.fullPath);
    const bytes = new Uint8Array(buffer);
    const decoded = await decodeXlsx(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      extname(this.fullPath),
    );
    const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
    runInAction(() => {
      this.snapshotState = decoded.snapshot;
      this.savedFingerprintState = workbookFingerprint(decoded.snapshot);
      this.saveModeState = decoded.saveMode;
      this.lossyReasonsState = decoded.lossyReasons;
      this.parseWarningsState = decoded.parseWarnings;
      this.lastModifiedTime = stat?.mtime ?? Date.now();
      this.pendingEditState = false;
      this.externalChangesState = false;
    });
  }

  private async writeSnapshot(targetPath: string): Promise<void> {
    if (!this.snapshotState) return;
    this.saveInProgress = true;
    try {
      const bytes = await encodeXlsx(this.snapshotState);
      await this.transport.file.saveBase64ToFile(targetPath, bytesToBase64(bytes));
    } finally {
      this.saveInProgress = false;
    }
    if (this.externalCheckQueued) {
      this.externalCheckQueued = false;
      await this.handleExternalChange();
    }
  }

  override dispose(): void {
    this.snapshotState = null;
    super.dispose();
  }
}