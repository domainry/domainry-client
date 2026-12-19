import type { KnowledgeCitationContext } from '@verdent/core/services/Application/KnowledgeAgentToolPort';
import type { ProjectRef, WorkspaceRef } from './projectSource';

export type EditorTarget = { kind: 'standalone' } | { kind: 'workspace'; ref: WorkspaceRef };

export interface EditorNavigationRequest {
  /** Open detail content, or select a project editor tab where the shell supports it. */
  presentation: 'detail' | 'project';
  target: EditorTarget;
  fileTreeVisible?: boolean;
  leftPanelTab?: 'explorer' | 'git' | 'search';
  editorMode?: 'files' | 'subagent';
}

export interface PreviewNavigationRequest {
  url: string;
  /** Stable source identity for reusing a document tab across signed URLs. */
  resourceKey?: string;
  title?: string;
  routes?: Array<{ path: string; label: string }>;
  projectRef?: ProjectRef;
  workspacePath?: string;
  /** Let the shell use its native file handler when the file is local. */
  preferSystemOpen?: boolean;
  previewPending?: boolean;
  previewError?: string;
  /** Render an authorized source document directly in a top-level detail tab. */
  sourceDocument?: {
    href: string;
    context?: KnowledgeCitationContext;
    page?: number;
    landscape: boolean;
  };
}

/** The returned guard expires when the owning shell navigates away. */
export type EditorNavigationGuard = () => boolean;
