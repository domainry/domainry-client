// Platform detection
import type { ModelTransport } from '../../models/modelTransport';
import type { ProjectSourceKind } from '../../models/projectSource';

const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform);

// Keyboard shortcuts configuration
export const SHORTCUTS = {
  RENAME: { key: 'Enter' },
  DELETE: { key: 'Delete' },
  COPY: { key: 'c', modifier: isMac ? 'metaKey' : 'ctrlKey' },
  CUT: { key: 'x', modifier: isMac ? 'metaKey' : 'ctrlKey' },
  PASTE: { key: 'v', modifier: isMac ? 'metaKey' : 'ctrlKey' },
  ARROW_UP: { key: 'ArrowUp' },
  ARROW_DOWN: { key: 'ArrowDown' },
  ESCAPE: { key: 'Escape' },
} as const;

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileTreeNode[];
  isExpanded?: boolean;
  isLoading?: boolean;
  isLoaded?: boolean;
  isRoot?: boolean;
  isSymlink?: boolean;
  symlinkTarget?: string;
  gitStatus?: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked' | 'conflicted';
  gitStaged?: boolean;
}

export interface FileExplorerProps {
  workingDir: string | undefined;
  projectId: number | undefined;
  projectType?: 'local' | 'remote';
  remoteReady?: boolean;
  workspaceId?: string;
  workspaceServicesKey?: string;
  transport?: ModelTransport;
  projectSource?: ProjectSourceKind;
  storageScope?: string;
  selectedFile: string | null;
  searchKeyword?: string;
  searchResultPaths?: string[];
  onFileSelect: (filePath: string) => void;
  onPreviewMarkdown: (filePath: string) => Promise<void>;
  initialExpandedPath?: string;
}

export interface FileExplorerRef {
  createFile: () => void;
  createFolder: () => void;
  refresh: () => Promise<void>;
  collapseAll: () => void;
  syncExpandedState: () => void;
}

// Clipboard types
export interface ClipboardState {
  path: string;
  operation: 'copy' | 'cut';
}

export class UserCancellationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserCancellationError';
  }
}

// Inline editing types
export interface InlineEditingState {
  path: string;
  originalName: string;
  editValue: string;
}

// Drag and drop types
export interface DragState {
  draggedNode: FileTreeNode | null;
  dragOverNode: FileTreeNode | null;
  isDragging: boolean;
}
