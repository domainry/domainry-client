import type { EditorTab } from '@verdent/shared';
import type * as monaco from 'monaco-editor';
import type { ModelTransport } from '../../../models/modelTransport';

/**
 * TabContext provides all necessary context information for tab descriptors.
 *
 * Design principle: Context only contains passive data, not callbacks.
 * Components should access global services (AppController, etc.) directly when needed.
 */
export interface TabContext {
  // Basic context
  projectId: number;

  /** worktree dir */
  workingDir: string;

  /** Source-aware project transport. Local uses Electron IPC; cloud uses the proxy transport. */
  transport?: ModelTransport;

  // Monaco editor context (for FileTabDescriptor)
  // These are optional because they're only needed for file type tabs
  monacoOptions?: monaco.editor.IStandaloneEditorConstructionOptions;
  onMonacoMount?: (editor: monaco.editor.IStandaloneCodeEditor) => void;
}

export interface TabComponentProps<TTab extends EditorTab = EditorTab> {
  tab: TTab;
  context: TabContext;
}

export interface TabCapabilities {
  canSave: boolean;
  showFileIcon: boolean;
  canDrag: boolean;
  showWarningIcon?: (tab: EditorTab) => boolean;
  actions?: string[];
}

export interface TabDescriptor<TTab extends EditorTab = EditorTab, TParams = unknown> {
  type: TTab['type'];

  getId: (params: TParams) => string;
  create: (params: TParams, ctx: TabContext) => TTab | Promise<TTab>;

  Component: React.ComponentType<TabComponentProps<TTab>>;

  save?: (tab: TTab, ctx: TabContext) => Promise<void>;
  beforeClose?: (tab: TTab, ctx: TabContext) => boolean | Promise<boolean>;
  onExternalFileChange?: (tab: TTab, ctx: TabContext) => void;

  capabilities?: Partial<TabCapabilities>;
}
