/**
 * WorkspaceEditorContext - Context definition for EditorService
 *
 * Separated to allow hooks and provider to import from a shared location.
 */

import { createContext } from 'react';
import type { EditorService, EditorGroup } from '../../../services/editor';
import type { EditorGroupService } from '../../../services/editor/EditorGroupService';
import type { EditorGroupStore } from '../../../models/editor/EditorGroupStore';
import type { AutoSaveService } from '../../../services/editor/AutoSaveService';
import type { FileWatcherService } from '../../../services/editor/FileWatcherService';
import type { EditorPaneOverrides } from './editorPaneOverrides';

export interface WorkspaceEditorContextValue {
  editorService: EditorService;
  editorGroupService: EditorGroupService;
  editorGroupStore: EditorGroupStore;
  defaultGroup: EditorGroup;
  isRestoring: boolean;
  autoSaveService: AutoSaveService;
  fileWatcherService: FileWatcherService;
  editorPaneOverrides?: EditorPaneOverrides;
}

export const WorkspaceEditorContext = createContext<WorkspaceEditorContextValue | null>(null);
