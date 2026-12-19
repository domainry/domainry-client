/**
 * DiffEditorInput - Represents a diff editor comparing two files
 *
 * Based on VS Code's DiffEditorInput architecture.
 */

import { makeObservable } from 'mobx';
import { DiffEditorModel } from './DiffEditorModel';
import type { EditorInput, Verbosity } from './EditorInput';
import { EditorInputCapabilities } from './EditorInput';
import { SideBySideEditorInput } from './SideBySideEditorInput';
import { TextEditorModel } from './TextEditorModel';
import type { ISaveConflictContext } from './EditorService';

interface IDiffEditorInputLabels {
  readonly name: string;
  readonly shortDescription: string | undefined;
  readonly mediumDescription: string | undefined;
  readonly longDescription: string | undefined;
  readonly forceDescription: boolean;
  readonly shortTitle: string;
  readonly mediumTitle: string;
  readonly longTitle: string;
}

export interface IUntypedDiffEditorInput {
  original: { resource: string };
  modified: { resource: string };
  label?: string;
  description?: string;
  options?: {
    pinned?: boolean;
    preserveFocus?: boolean;
  };
}

function shorten(paths: string[]): string[] {
  // Simple implementation: find common prefix and remove it
  if (paths.length < 2) return paths;

  const [first, second] = paths;
  const firstParts = first.split('/');
  const secondParts = second.split('/');

  let commonLength = 0;
  const minLength = Math.min(firstParts.length, secondParts.length);

  for (let i = 0; i < minLength - 1; i++) {
    if (firstParts[i] === secondParts[i]) {
      commonLength++;
    } else {
      break;
    }
  }

  if (commonLength === 0) return paths;

  return [firstParts.slice(commonLength).join('/'), secondParts.slice(commonLength).join('/')];
}

export class DiffEditorInput extends SideBySideEditorInput {
  private cachedModel: DiffEditorModel | undefined;
  private readonly labels: IDiffEditorInputLabels;
  private readonly forceOpenAsBinary: boolean | undefined;

  readonly original: EditorInput; // Left side
  readonly modified: EditorInput; // Right side
  readonly saveConflictContext?: ISaveConflictContext;

  constructor(
    preferredName: string | undefined,
    preferredDescription: string | undefined,
    original: EditorInput,
    modified: EditorInput,
    forceOpenAsBinary?: boolean,
    saveConflictContext?: ISaveConflictContext,
  ) {
    super(preferredName, preferredDescription, original, modified);
    this.original = original;
    this.modified = modified;
    this.forceOpenAsBinary = forceOpenAsBinary;
    this.saveConflictContext = saveConflictContext;
    this.labels = this.computeLabels();

    // 使用 makeObservable 以支持继承,所有属性都是 readonly 不需要响应式
    makeObservable(this, {});
  }

  override get typeId(): string {
    return 'workbench.editors.diffEditorInput';
  }

  override get editorId(): string | undefined {
    return this.modified.editorId === this.original.editorId ? this.modified.editorId : undefined;
  }

  override get capabilities(): EditorInputCapabilities {
    let capabilities = super.capabilities;

    if (this.labels.forceDescription) {
      capabilities |= EditorInputCapabilities.ForceDescription;
    }

    return capabilities;
  }

  /**
   * Get the resolved diff model (if available)
   */
  get model(): DiffEditorModel | undefined {
    return this.cachedModel;
  }

  private computeLabels(): IDiffEditorInputLabels {
    // Name
    let name: string;
    let forceDescription = false;
    if (this.preferredName) {
      name = this.preferredName;
    } else {
      const originalName = this.original.getName();
      const modifiedName = this.modified.getName();

      name = `${originalName} ↔ ${modifiedName}`;

      // Enforce description when the names are identical
      forceDescription = originalName === modifiedName;
    }

    // Description
    let shortDescription: string | undefined;
    let mediumDescription: string | undefined;
    let longDescription: string | undefined;

    if (this.preferredDescription) {
      shortDescription = this.preferredDescription;
      mediumDescription = this.preferredDescription;
      longDescription = this.preferredDescription;
    } else {
      shortDescription = this.computeLabel(
        this.original.getDescription(0),
        this.modified.getDescription(0),
      );
      longDescription = this.computeLabel(
        this.original.getDescription(2),
        this.modified.getDescription(2),
      );

      // Medium Description: try to be verbose by computing
      // a label that resembles the difference between the two
      const originalMediumDescription = this.original.getDescription(1);
      const modifiedMediumDescription = this.modified.getDescription(1);
      if (
        typeof originalMediumDescription === 'string' &&
        typeof modifiedMediumDescription === 'string' &&
        (originalMediumDescription || modifiedMediumDescription)
      ) {
        const [shortenedOriginal, shortenedModified] = shorten([
          originalMediumDescription,
          modifiedMediumDescription,
        ]);
        mediumDescription = this.computeLabel(shortenedOriginal, shortenedModified);
      }
    }

    // Title
    let shortTitle = this.computeLabel(
      this.original.getTitle(0) ?? this.original.getName(),
      this.modified.getTitle(0) ?? this.modified.getName(),
      ' ↔ ',
    );
    let mediumTitle = this.computeLabel(
      this.original.getTitle(1) ?? this.original.getName(),
      this.modified.getTitle(1) ?? this.modified.getName(),
      ' ↔ ',
    );
    let longTitle = this.computeLabel(
      this.original.getTitle(2) ?? this.original.getName(),
      this.modified.getTitle(2) ?? this.modified.getName(),
      ' ↔ ',
    );

    const preferredTitle = this.getPreferredTitle();
    if (preferredTitle) {
      if (shortTitle) shortTitle = `${preferredTitle} (${shortTitle})`;
      if (mediumTitle) mediumTitle = `${preferredTitle} (${mediumTitle})`;
      if (longTitle) longTitle = `${preferredTitle} (${longTitle})`;
    }

    return {
      name,
      shortDescription,
      mediumDescription,
      longDescription,
      forceDescription,
      shortTitle: shortTitle ?? name,
      mediumTitle: mediumTitle ?? name,
      longTitle: longTitle ?? name,
    };
  }

  private computeLabel(
    originalLabel: string | undefined,
    modifiedLabel: string | undefined,
    separator = ' - ',
  ): string | undefined {
    if (!originalLabel || !modifiedLabel) {
      return undefined;
    }

    if (originalLabel === modifiedLabel) {
      return modifiedLabel;
    }

    return `${originalLabel}${separator}${modifiedLabel}`;
  }

  override getName(): string {
    return this.labels.name;
  }

  override getDescription(verbosity: Verbosity = 1): string | undefined {
    switch (verbosity) {
      case 0:
        return this.labels.shortDescription;
      case 2:
        return this.labels.longDescription;
      case 1:
      default:
        return this.labels.mediumDescription;
    }
  }

  override getTitle(verbosity: Verbosity = 1): string {
    switch (verbosity) {
      case 0:
        return this.labels.shortTitle;
      case 2:
        return this.labels.longTitle;
      default:
      case 1:
        return this.labels.mediumTitle;
    }
  }

  override async resolve(): Promise<DiffEditorModel> {
    // Reuse cached model if still valid to avoid re-creating on repeated resolve() calls
    // (e.g., clicking compare button multiple times)
    // The internal TextEditorModels are shared references via modelCache,
    // so content updates are automatically reflected.
    if (this.cachedModel && !this.cachedModel.isDisposed) {
      return this.cachedModel;
    }

    const resolvedModel = await this.createModel();
    this.cachedModel = resolvedModel;
    return this.cachedModel;
  }

  private async createModel(): Promise<DiffEditorModel> {
    const [originalEditorModel, modifiedEditorModel] = await Promise.all([
      this.original.resolve(),
      this.modified.resolve(),
    ]);

    // If both are text models, return text diff editor model
    if (
      modifiedEditorModel instanceof TextEditorModel &&
      originalEditorModel instanceof TextEditorModel
    ) {
      return new DiffEditorModel(originalEditorModel, modifiedEditorModel);
    }

    // Otherwise return normal diff model
    return new DiffEditorModel(originalEditorModel, modifiedEditorModel);
  }

  override toUntyped(): IUntypedDiffEditorInput | undefined {
    const originalUntyped = this.original.toUntyped();
    const modifiedUntyped = this.modified.toUntyped();

    if (
      !originalUntyped ||
      typeof originalUntyped !== 'object' ||
      !('resource' in originalUntyped) ||
      !modifiedUntyped ||
      typeof modifiedUntyped !== 'object' ||
      !('resource' in modifiedUntyped)
    ) {
      return undefined;
    }

    return {
      original: { resource: (originalUntyped as { resource: string }).resource },
      modified: { resource: (modifiedUntyped as { resource: string }).resource },
      label: this.preferredName ?? undefined,
      description: this.preferredDescription ?? undefined,
      options: {
        pinned: true,
      },
    };
  }

  override matches(other: EditorInput | unknown): boolean {
    if (this === other) return true;

    if (other instanceof DiffEditorInput) {
      return (
        this.modified.matches(other.modified) &&
        this.original.matches(other.original) &&
        other.forceOpenAsBinary === this.forceOpenAsBinary
      );
    }

    // Match untyped diff input
    if (typeof other === 'object' && other !== null && 'original' in other && 'modified' in other) {
      return (
        this.modified.matches((other as any).modified) &&
        this.original.matches((other as any).original)
      );
    }

    return false;
  }

  /**
   * 清理资源
   *
   * 注意：不 dispose cachedModel，因为：
   * 1. DiffEditorModel 只是包装器，真实的 TextEditorModel 由各自的 FileEditorInput 管理
   * 2. 如果这里 dispose，会导致 Monaco DiffEditor 还在使用时模型就被清理
   * 3. 参考 VSCode：DiffEditorInput 不负责 dispose 子模型
   */
  override dispose(): void {
    // 只清空缓存引用，不调用 dispose
    this.cachedModel = undefined;
    super.dispose();
  }
}
