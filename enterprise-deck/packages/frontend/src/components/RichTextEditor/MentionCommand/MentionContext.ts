import type { FileItem } from '@verdent/shared';
import type { InputboxActionTelemetryContext } from '@/components/Chatbox/logChatbox';
import type { ModelTransport } from '@/models/modelTransport';
import type { ProjectSourceKind } from '@/models/projectSource';

export type MentionPage =
  | 'fs'
  | 'subagent'
  | 'task'
  | 'plan'
  | 'skill'
  | 'knowledge'
  | 'terminal'
  | 'project'
  | 'project-workspace'
  | 'new-project'
  | 'home';

/** How the mention menu was triggered: inline `@` vs the toolbar plus button. */
export type MentionSource = 'at' | 'plus';

export interface TerminalInfo {
  id: string;
  name: string;
  type: string;
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  type: string;
  path: string;
  branch?: string;
}

export interface ProjectInfo {
  id: number;
  source: ProjectSourceKind;
  name: string;
  path: string;
  workspaces: WorkspaceInfo[];
}

export interface DisabledMentionPage {
  page: MentionPage;
  reason?: string;
  /** When true, the entry is removed from the menu entirely instead of shown as disabled. */
  hidden?: boolean;
}

export interface MentionContext {
  getCliAgent?: () => string | undefined;
  getWorkingDir: () => string;
  getProjectId: () => number | undefined;
  /** 打开文件到编辑器 */
  openFile?: (filePath: string, startLine?: number, endLine?: number) => void;
  /** 获取最近打开的文件列表（来自编辑器 tabs） */
  getRecentFiles?: () => FileItem[];
  /** 获取当前 workspace 的终端列表 */
  getTerminals?: () => TerminalInfo[];
  /** Source-aware backend transport for file, plan, and Skill lookups. */
  getTransport?: () => Pick<ModelTransport, 'file' | 'client' | 'skills'>;
  /** Current project source; local desktop and cloud container projects share numeric ids. */
  getProjectSource?: () => ProjectSourceKind;
  /** 获取项目列表 */
  getProjects?: () => ProjectInfo[];
  /** 触发文件/图片选择器 */
  onPickFiles?: () => void;
  /**
   * 打开本地项目（New project → Open project）。
   * 成功新建单个项目时返回该项目，调用方据此把它作为 mention 插入编辑器；
   * 取消、失败或一次创建多个项目时返回 undefined。
   */
  onOpenProject?: () => Promise<ProjectInfo | undefined>;
  /** Create a Cloud project and return the project info that can be inserted into the editor. */

  /** Whether the host is in manager mode (engine maps this + trigger source to home pages) */
  isManagerMode?: () => boolean;
  /** Enterprise-only, authenticated Knowledge Catalog availability. */
  isKnowledgeScopeEnabled?: () => boolean;
  /** Returns mention pages that should be disabled (e.g. based on current model) */
  getDisabledMentionPages?: () => DisabledMentionPage[];

  /** Current plan mode state (for rendering toggle in popover) */
  planMode?: () => boolean;
  /** Toggle plan mode on/off */
  onTogglePlanMode?: () => void;
  /** Open the Skills configuration owned by the current conversation surface. */
  onOpenSkillsSettings?: () => void;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
  /** Optional LongRun state displayed as Goal mode when the caller enables that capability */
  deepMode?: () => boolean;
  /** Toggle Goal mode on/off when the caller enables that capability */
  onToggleDeepMode?: () => void;
}
