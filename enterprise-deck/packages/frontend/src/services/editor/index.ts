/**
 * Editor Service - VS Code-inspired editor architecture
 *
 * Core entities and services for managing editors in a workspace.
 */

import { EditorGroupStore } from '../../models/editor/EditorGroupStore';
import { ThemeStore } from '../../models/theme';
import { MonacoThemeService } from '../theme';
import { EditorGroupService } from './EditorGroupService';
import { EditorService } from './EditorService';

// Core abstractions
export {
  EditorInput,
  EditorInputCapabilities,
  Verbosity,
  type IEditorInputOptions,
} from './EditorInput';
export { EditorModel } from './EditorModel';

// Concrete implementations
export {
  FileEditorInput,
  type IFileEditorInputOptions,
  type IUntypedFileEditorInput,
} from './FileEditorInput';
export { CsvEditorInput, type ICsvEditorInputOptions } from './CsvEditorInput';
export { ImageEditorInput, type IImageEditorInputOptions } from './ImageEditorInput';
export { MarkdownPreviewInput, type IMarkdownPreviewInputOptions } from './MarkdownPreviewInput';
export { MediaEditorInput, type IMediaEditorInputOptions } from './MediaEditorInput';
export { OfficeEditorInput, type IOfficeEditorInputOptions } from './OfficeEditorInput';
export { XlsxEditorInput, type IXlsxEditorInputOptions } from './XlsxEditorInput';
export { PdfEditorInput, type IPdfEditorInputOptions } from './PdfEditorInput';
export { PlanEditorInput, type IPlanEditorInputOptions } from './PlanEditorInput';
export { SubagentEditorInput, type ISubagentEditorInputOptions } from './SubagentEditorInput';
export { BrowserEditorInput, type IBrowserEditorInputOptions } from './BrowserEditorInput';
export { BrowserEditorModel, type IBrowserEditorModelOptions } from './BrowserEditorModel';
export { TextEditorModel, type ITextEditorModelOptions } from './TextEditorModel';

// Side-by-side and diff
export { DiffEditorInput, type IUntypedDiffEditorInput } from './DiffEditorInput';
export { DiffEditorModel } from './DiffEditorModel';
export { SideBySideEditorInput } from './SideBySideEditorInput';

// Changes viewer
export { ChangesEditorInput, type IUntypedChangesEditorInput } from './ChangesEditorInput';
export { ChangesEditorModel } from './ChangesEditorModel';

// Utils
export { getEditorInputFilePath } from './editorInputUtils';

// Group and services
export { EditorGroup, type IEditorOpenOptions, type IEditorTabState } from './EditorGroup';
export { EditorModelCache } from './EditorModelCache';
export { EditorPersistenceService, editorPersistenceService } from './EditorPersistenceService';
export { EditorService, type IEditorServiceOptions } from './EditorService';

// DI services and stores
export { EditorGroupStore } from '../../models/editor/EditorGroupStore';
export { EditorGroupService } from './EditorGroupService';

/**
 * Ensure all editor services are registered with the DI container.
 * Call this at the top level before using any editor services.
 *
 * Note: EditorService is NOT included here because it requires runtime parameters
 * and is manually created by WorkspaceEditorProvider.
 */
export function ensureEditorServicesRegistered(): void {
  const registeredServices = [EditorGroupStore, EditorGroupService, ThemeStore, MonacoThemeService];

  for (const serviceCtor of registeredServices) {
    if (!serviceCtor) {
      throw new Error('[Editor] 服务注册失败：服务构造函数缺失');
    }
  }

  // 触发装饰器执行
  void EditorGroupStore;
  void EditorGroupService;
  void ThemeStore;
  void MonacoThemeService;
}
