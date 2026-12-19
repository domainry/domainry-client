/**
 * BrowserEditorInput - Embedded browser editor input
 * Opens a URL in a webview tab within the editor area.
 */

import { observable, makeObservable } from 'mobx';
import { EditorInput, EditorInputCapabilities } from './EditorInput';
import { BrowserEditorModel } from './BrowserEditorModel';
import { t } from '@lingui/core/macro';
import type { ProjectSourceKind } from '../../models/projectSource';

export interface IBrowserEditorInputOptions {
  url: string;
  projectId: number;
  /** Desktop project source. Local is the compatibility default. */
  projectSource?: ProjectSourceKind;
  /**
   * Manager session this browser belongs to. When set, the embedded browser
   * tabs are isolated per manager session (manager window). Undefined in the
   * regular project workbench.
   */
  managerSessionId?: string;
}

export class BrowserEditorInput extends EditorInput {
  static readonly ID = 'workbench.editors.browserEditorInput';

  readonly url: string;
  readonly projectId: number;
  readonly projectSource: ProjectSourceKind;
  readonly managerSessionId?: string;

  private _model: BrowserEditorModel | null = null;
  private _displayName: string;

  constructor(options: IBrowserEditorInputOptions) {
    super();
    this.url = options.url;
    this.projectId = options.projectId;
    this.projectSource = options.projectSource ?? 'local';
    this.managerSessionId = options.managerSessionId;
    this._displayName = this.extractHostname(options.url);

    makeObservable<this, '_model' | '_displayName'>(this, {
      _model: observable,
      _displayName: observable,
    });
  }

  override get typeId(): string {
    return BrowserEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.Readonly;
  }

  get displayName(): string {
    return this._displayName;
  }

  setDisplayName(name: string): void {
    this._displayName = name;
  }

  override getName(): string {
    return this._displayName || t`Browser`;
  }

  override matches(otherInput: EditorInput): boolean {
    if (otherInput === this) return true;
    if (!(otherInput instanceof BrowserEditorInput)) return false;
    return (
      otherInput.url === this.url &&
      otherInput.projectId === this.projectId &&
      otherInput.projectSource === this.projectSource &&
      otherInput.managerSessionId === this.managerSessionId
    );
  }

  override async resolve(): Promise<BrowserEditorModel> {
    if (!this._model) {
      this._model = new BrowserEditorModel({ url: this.url });
    }
    return this._model;
  }

  private extractHostname(url: string): string {
    if (!url || url === 'about:blank') return t`Browser`;
    try {
      const parsed = new URL(url);
      return parsed.hostname || t`Browser`;
    } catch {
      return url || t`Browser`;
    }
  }
}
