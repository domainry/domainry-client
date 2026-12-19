/**
 * EditorInput - Abstract base class for all editor inputs
 *
 * Inspired by VS Code's EditorInput architecture:
 * - Represents the input side of an editor (what is being edited)
 * - Contains metadata and identity
 * - Manages lifecycle and capabilities
 * - Resolves to an EditorModel when opened
 */

import { makeObservable, observable, computed } from 'mobx';
import type { EditorModel } from './EditorModel';

export enum EditorInputCapabilities {
  None = 0,
  Readonly = 1 << 0,
  Singleton = 1 << 1,
  RequiresTrust = 1 << 2,
  CanSplitInGroup = 1 << 3,
  ForceDescription = 1 << 4,
  MultipleEditors = 1 << 5,
}

export enum Verbosity {
  SHORT = 0,
  MEDIUM = 1,
  LONG = 2,
}

export interface IEditorInputOptions {
  /**
   * Whether the editor input should be forced to open in a new tab.
   * Default: false
   */
  forceNewTab?: boolean;

  /**
   * Whether to preserve focus when opening the editor.
   * Default: false
   */
  preserveFocus?: boolean;

  /**
   * Whether to pin the tab when opening.
   * Default: false
   */
  pinned?: boolean;
}

export abstract class EditorInput {
  private static _nextId = 0;

  private readonly disposedState = observable.box(false);
  private _onWillDispose: (() => void)[] = [];

  /**
   * Unique identifier for this input instance.
   * Used for tracking loading/error states.
   */
  readonly id: string;

  constructor() {
    this.id = `editor-input-${EditorInput._nextId++}`;
    // 使用 makeObservable 明确指定可观察属性,以支持继承
    makeObservable(this, {
      isDisposed: computed,
    });
  }

  /**
   * Unique identifier for this input type.
   * Must be stable across sessions for serialization.
   */
  abstract get typeId(): string;

  /**
   * Preferred editor ID to open this input with.
   * Return undefined to use default editor.
   */
  get editorId(): string | undefined {
    return undefined;
  }

  /**
   * Capabilities of this editor input.
   */
  get capabilities(): EditorInputCapabilities {
    return EditorInputCapabilities.None;
  }

  hasCapability(capability: EditorInputCapabilities): boolean {
    return (this.capabilities & capability) !== 0;
  }

  /**
   * Short name displayed in the tab.
   */
  abstract getName(): string;

  /**
   * Description shown in various verbosity levels.
   */
  getDescription(verbosity: Verbosity = Verbosity.MEDIUM): string | undefined {
    return undefined;
  }

  /**
   * Full title (name + description) for tooltips.
   */
  getTitle(verbosity: Verbosity = Verbosity.MEDIUM): string {
    const name = this.getName();
    const description = this.getDescription(verbosity);
    return description ? `${name} - ${description}` : name;
  }

  /**
   * Resource URI for this input (if applicable).
   */
  get resource(): string | undefined {
    return undefined;
  }

  /**
   * Whether this input has unsaved changes.
   * Subclasses should override this to provide actual dirty state.
   */
  get isDirty(): boolean {
    return false;
  }

  /**
   * Resolve this input to an EditorModel.
   * Called when the editor is opened.
   */
  abstract resolve(): Promise<EditorModel>;

  /**
   * Check if this input matches another input or untyped input.
   */
  matches(other: EditorInput | unknown): boolean {
    return this === other;
  }

  /**
   * Convert to untyped representation for serialization.
   */
  toUntyped(): unknown {
    return undefined;
  }

  /**
   * Whether this input has been disposed.
   */
  get isDisposed(): boolean {
    return this.disposedState.get();
  }

  /**
   * Register callback to be called when input will be disposed.
   */
  onWillDispose(callback: () => void): () => void {
    this._onWillDispose.push(callback);
    return () => {
      const index = this._onWillDispose.indexOf(callback);
      if (index >= 0) {
        this._onWillDispose.splice(index, 1);
      }
    };
  }

  /**
   * 立即释放关联资源的引用（如 model cache）
   * 用于 tab 关闭时立即降低引用计数，而不等待 dispose
   *
   * 子类可选实现此方法
   */
  releaseResources(): void {
    // 默认空实现，子类可覆盖
  }

  /**
   * Dispose this input and clean up resources.
   */
  dispose(): void {
    if (this.disposedState.get()) return;

    this.disposedState.set(true);
    this._onWillDispose.forEach(cb => cb());
    this._onWillDispose = [];
  }
}
