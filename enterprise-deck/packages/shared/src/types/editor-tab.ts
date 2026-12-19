export interface FileEditorTab {
  type: 'file';
  id: string;
  filePath: string;
  fileName: string;
  content: string;
  originalContent: string;
  isDirty: boolean;
  isUnavailable?: boolean;
  position?: { lineNumber: number; column: number };
  viewState?: unknown;
}

export interface DiffEditorTab {
  type: 'diff';
  id: string;
  filePath: string;
  fileName: string;
  staged: boolean;
  isDirty: false;
}

export interface ChangesEditorTab {
  type: 'changes';
  id: string;
  fileName: string;
  sessionId?: string;
  fromCheckpointId?: string;
  toCheckpointId?: string;
  commitHash?: string;
  projectId?: number;
  targetFile?: string;
  targetLine?: number;
  targetLineEnd?: number;
  isDirty: false;
}

export interface PdfViewerTab {
  type: 'pdf';
  id: string;
  filePath: string;
  fileName: string;
  isDirty: false;
}

export interface MediaViewerTab {
  type: 'media';
  id: string;
  filePath: string;
  fileName: string;
  mediaType: 'video' | 'audio';
  isDirty: false;
}

export interface OfficeViewerTab {
  type: 'office';
  id: string;
  filePath: string;
  fileName: string;
  officeType: 'docx' | 'xlsx';
  isDirty: false;
}

export interface CsvViewerTab {
  type: 'csv';
  id: string;
  filePath: string;
  fileName: string;
  isDirty: false;
}

export interface MarkdownPreviewTab {
  type: 'markdown-preview';
  id: string;
  filePath?: string;
  title: string;
  fileName: string;
  markdown: string;
  isDirty: false;
  isUnavailable?: boolean;
}

export interface PlanTab {
  type: 'plan';
  id: string;
  title: string;
  fileName: string;
  markdown: string;
  originalMarkdown: string;
  isDirty: boolean;
  editable: boolean;
  toolReqId: string;
  sessionId: string;
}

export type EditorTab =
  | FileEditorTab
  | DiffEditorTab
  | ChangesEditorTab
  | PdfViewerTab
  | MediaViewerTab
  | OfficeViewerTab
  | CsvViewerTab
  | MarkdownPreviewTab
  | PlanTab;

export type FileExtension = string;

export interface TabTypeDescriptor {
  type: EditorTab['type'];
  canHandle: (filePath: string) => boolean;
  priority?: number;
}
