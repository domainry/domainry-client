/**
 * SideBySideEditorInput - Base class for side-by-side editors
 *
 * Represents an editor with primary (right) and secondary (left) sides.
 */

import { makeObservable, computed } from 'mobx';
import { EditorInput, EditorInputCapabilities, type Verbosity } from './EditorInput';
import type { EditorModel } from './EditorModel';

export abstract class SideBySideEditorInput extends EditorInput {
  static readonly ID = 'workbench.editorinputs.sidebysideEditorInput';

  protected readonly preferredName: string | undefined;
  protected readonly preferredDescription: string | undefined;

  readonly secondary: EditorInput; // Left side (original)
  readonly primary: EditorInput; // Right side (modified)

  private readonly hasIdenticalSides: boolean;

  constructor(
    preferredName: string | undefined,
    preferredDescription: string | undefined,
    secondary: EditorInput,
    primary: EditorInput,
  ) {
    super();
    this.preferredName = preferredName;
    this.preferredDescription = preferredDescription;
    this.secondary = secondary;
    this.primary = primary;
    this.hasIdenticalSides = primary.matches(secondary);

    // 使用 makeObservable 以支持继承
    makeObservable(this, {
      isDirty: computed,
    });

    // Register disposal handlers
    const disposeHandler = () => {
      if (!this.isDisposed) {
        this.dispose();
      }
    };

    this.secondary.onWillDispose(disposeHandler);
    this.primary.onWillDispose(disposeHandler);
  }

  override get typeId(): string {
    return SideBySideEditorInput.ID;
  }

  override get capabilities(): EditorInputCapabilities {
    // Use primary capabilities as main capabilities
    let capabilities = this.primary.capabilities;

    // Remove CanSplitInGroup which is only relevant to single editors
    capabilities &= ~EditorInputCapabilities.CanSplitInGroup;

    // Trust: should be considered for both sides
    if (this.secondary.hasCapability(EditorInputCapabilities.RequiresTrust)) {
      capabilities |= EditorInputCapabilities.RequiresTrust;
    }

    // Singleton: should be considered for both sides
    if (this.secondary.hasCapability(EditorInputCapabilities.Singleton)) {
      capabilities |= EditorInputCapabilities.Singleton;
    }

    // Indicate we show more than one editor
    capabilities |= EditorInputCapabilities.MultipleEditors;

    return capabilities;
  }

  override get resource(): string | undefined {
    if (this.hasIdenticalSides) {
      // Pretend to be just primary side when both sides are the same
      return this.primary.resource;
    }
    return undefined;
  }

  /**
   * 检查 primary 侧是否有未保存的修改
   * 参考 VSCode: DiffEditor 的 dirty 状态由 primary 侧决定
   */
  get isDirty(): boolean {
    return (this.primary as any).isDirty ?? false;
  }

  override getName(): string {
    const preferredName = this.getPreferredName();
    if (preferredName) {
      return preferredName;
    }

    if (this.hasIdenticalSides) {
      return this.primary.getName();
    }

    return `${this.secondary.getName()} ↔ ${this.primary.getName()}`;
  }

  protected getPreferredName(): string | undefined {
    return this.preferredName;
  }

  override getDescription(verbosity: Verbosity = 1): string | undefined {
    const preferredDescription = this.getPreferredDescription();
    if (preferredDescription) {
      return preferredDescription;
    }

    if (this.hasIdenticalSides) {
      return this.primary.getDescription(verbosity);
    }

    return undefined;
  }

  protected getPreferredDescription(): string | undefined {
    return this.preferredDescription;
  }

  override getTitle(verbosity: Verbosity = 1): string {
    let title: string;
    if (this.hasIdenticalSides) {
      title = this.primary.getTitle(verbosity) ?? this.getName();
    } else {
      title = super.getTitle(verbosity);
    }

    const preferredTitle = this.getPreferredTitle();
    if (preferredTitle) {
      title = `${preferredTitle} (${title})`;
    }

    return title;
  }

  protected getPreferredTitle(): string | undefined {
    if (this.preferredName && this.preferredDescription) {
      return `${this.preferredName} ${this.preferredDescription}`;
    }
    return undefined;
  }

  override matches(other: EditorInput | unknown): boolean {
    if (this === other) return true;

    if (other instanceof SideBySideEditorInput) {
      return this.primary.matches(other.primary) && this.secondary.matches(other.secondary);
    }

    return false;
  }

  override dispose(): void {
    // Note: We don't dispose primary/secondary inputs here
    // They are managed independently and may be used by other inputs
    super.dispose();
  }
}
