import type { IWorkbookData } from '@univerjs/core';
import { computed, makeObservable, observable, runInAction } from 'mobx';
import { isAbsolute, joinPath, normalizePath } from '../../platform/common/path';
import { type CsvDocument, parseCsv, serializeCsv } from './csvCodec';
import type { EditorModelTransport } from './editorTransport';
import { resolveEditorModelTransport } from './editorTransport';
import { EditorModel } from './EditorModel';
import type { SaveConflictError } from './TextEditorModel';
import { workbookRows, workbookStyleFingerprint } from './xlsxCodec';

export interface ICsvEditorModelOptions {
  resource: string;
  projectId: number;
  filePath: string;
  workingDir: string;
  transport?: EditorModelTransport;
}

export class CsvEditorModel extends EditorModel {
  readonly resource: string;
  readonly projectId: number;
  readonly filePath: string;
  readonly workingDir: string;
  readonly transport: ReturnType<typeof resolveEditorModelTransport>;

  private contentState = '';
  private savedContentState = '';
  private documentState = parseCsv('');
  private lastModifiedTime = 0;
  private pendingEditState = false;
  private externalChangesState = false;
  private unavailableState = false;
  private reloadRevisionState = 0;
  private saveInProgress = false;
  private externalCheckQueued = false;
  private workbookSnapshotState: IWorkbookData | null = null;
  private savedStyleFingerprintState = '';

  constructor(options: ICsvEditorModelOptions) {
    super();
    this.resource = options.resource;
    this.projectId = options.projectId;
    this.filePath = options.filePath;
    this.workingDir = options.workingDir;
    this.transport = resolveEditorModelTransport(options.transport);

    makeObservable<
      this,
      | 'contentState'
      | 'documentState'
      | 'externalChangesState'
      | 'pendingEditState'
      | 'reloadRevisionState'
      | 'savedContentState'
      | 'unavailableState'
      | 'workbookSnapshotState'
      | 'savedStyleFingerprintState'
    >(this, {
      contentState: observable,
      documentState: observable.ref,
      externalChangesState: observable,
      pendingEditState: observable,
      reloadRevisionState: observable,
      savedContentState: observable,
      unavailableState: observable,
      workbookSnapshotState: observable.ref,
      savedStyleFingerprintState: observable,
      content: computed,
      document: computed,
      isDirty: computed,
      hasExternalChanges: computed,
      reloadRevision: computed,
      unavailable: computed,
      workbookSnapshot: computed,
      hasStyleChanges: computed,
    });
  }

  override get readonly(): boolean {
    return this.documentState.readonly;
  }

  get content(): string {
    return this.contentState;
  }

  get document(): CsvDocument {
    return this.documentState;
  }

  get isDirty(): boolean {
    return (
      this.pendingEditState ||
      this.contentState !== this.savedContentState ||
      this.hasStyleChanges
    );
  }

  get hasExternalChanges(): boolean {
    return this.externalChangesState;
  }

  get reloadRevision(): number {
    return this.reloadRevisionState;
  }

  get unavailable(): boolean {
    return this.unavailableState;
  }

  get workbookSnapshot(): IWorkbookData | null {
    return this.workbookSnapshotState;
  }

  get hasStyleChanges(): boolean {
    return Boolean(
      this.workbookSnapshotState &&
        workbookStyleFingerprint(this.workbookSnapshotState) !== this.savedStyleFingerprintState,
    );
  }

  get hasContentChanges(): boolean {
    return this.contentState !== this.savedContentState;
  }

  private get fullPath(): string {
    return isAbsolute(this.filePath)
      ? normalizePath(this.filePath)
      : joinPath(this.workingDir, this.filePath);
  }

  override async resolve(): Promise<void> {
    if (this.isResolved()) return;
    await this.loadFromDisk();
    await super.resolve();
  }

  updateWorkbook(snapshot: IWorkbookData): void {
    if (this.readonly) return;
    const rows = workbookRows(snapshot);
    const content = serializeCsv(rows, this.documentState.dialect);
    runInAction(() => {
      this.workbookSnapshotState = snapshot;
      this.contentState = content;
      this.documentState = parseCsv(content);
      this.pendingEditState = false;
      this.unavailableState = false;
    });
  }

  initializeWorkbook(snapshot: IWorkbookData): void {
    if (this.workbookSnapshotState) return;
    this.workbookSnapshotState = snapshot;
    this.savedStyleFingerprintState = workbookStyleFingerprint(snapshot);
  }

  acceptNormalizedWorkbookBaseline(snapshot: IWorkbookData): void {
    if (this.pendingEditState || this.contentState !== this.savedContentState) return;
    this.workbookSnapshotState = snapshot;
    this.savedStyleFingerprintState = workbookStyleFingerprint(snapshot);
  }

  markPendingEdit(): void {
    if (!this.readonly) this.pendingEditState = true;
  }

  clearPendingEdit(): void {
    this.pendingEditState = false;
  }

  async save(): Promise<void> {
    if (!this.isDirty || this.readonly) return;
    const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
    if (this.externalChangesState || (stat && stat.mtime > this.lastModifiedTime)) {
      const error = new Error('File has been modified externally.') as SaveConflictError;
      error.conflictType = 'external-modification';
      error.currentMtime = stat?.mtime ?? 0;
      error.expectedMtime = this.lastModifiedTime;
      throw error;
    }
    await this.writeCurrentContent();
  }

  async forceSave(): Promise<void> {
    if (!this.isDirty || this.readonly) return;
    await this.writeCurrentContent();
  }

  async reload(): Promise<void> {
    await this.loadFromDisk();
  }

  async discardChanges(): Promise<void> {
    await this.loadFromDisk();
  }

  async readDiskContent(): Promise<string> {
    return this.transport.file.readFile(this.projectId, this.fullPath);
  }

  markExternallyModified(): void {
    this.externalChangesState = true;
  }

  async handleExternalChange(): Promise<void> {
    if (this.saveInProgress) {
      this.externalCheckQueued = true;
      return;
    }

    const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
    if (stat?.mtime === this.lastModifiedTime) return;

    if (this.isDirty) {
      this.markExternallyModified();
      return;
    }

    await this.reload();
  }

  clearExternalModifiedMark(): void {
    this.externalChangesState = false;
  }

  markUnavailable(): void {
    this.unavailableState = true;
  }

  private async loadFromDisk(): Promise<void> {
    try {
      const content = await this.transport.file.readFile(this.projectId, this.fullPath);
      const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
      runInAction(() => {
        this.contentState = content;
        this.savedContentState = content;
        this.documentState = parseCsv(content);
        this.lastModifiedTime = stat?.mtime ?? 0;
        this.pendingEditState = false;
        this.externalChangesState = false;
        this.unavailableState = false;
        this.reloadRevisionState++;
        this.workbookSnapshotState = null;
        this.savedStyleFingerprintState = '';
      });
    } catch (error) {
      runInAction(() => {
        this.unavailableState = true;
      });
      throw error;
    }
  }

  private async writeCurrentContent(): Promise<void> {
    this.saveInProgress = true;
    try {
      await this.transport.file.writeFile(this.projectId, this.fullPath, this.contentState);
      const stat = await this.transport.file.getFileStat(this.projectId, this.fullPath);
      runInAction(() => {
        this.savedContentState = this.contentState;
        this.lastModifiedTime = stat?.mtime ?? Date.now();
        this.pendingEditState = false;
        this.externalChangesState = false;
        this.unavailableState = false;
        if (this.workbookSnapshotState) {
          this.savedStyleFingerprintState = workbookStyleFingerprint(this.workbookSnapshotState);
        }
      });
    } finally {
      this.saveInProgress = false;
    }

    if (this.externalCheckQueued) {
      this.externalCheckQueued = false;
      await this.handleExternalChange();
    }
  }
}
