import type { ChatTurnData } from '@verdent/shared';
import { createContext } from 'react';
import type { ManagerSessionModel } from '../../../models/ManagerSessionModel';
import { ProjectModel } from '../../../models/ProjectModel';
import type { ProjectRef } from '../../../models/projectSource';
import { SessionModel } from '../../../models/SessionModel';
import { WorkspaceModel } from '../../../models/WorkspaceModel';
import { ChatboxController } from '../../Chatbox/ChatboxController';
import type {
  CreationItem,
  FileCreationItem,
} from '../components/cards/MyCreationsCard/parseCreationPaths';

export interface FileToolActions {
  /** Override click on the file event (opens the diff by default) */
  onFileClick?: (
    filePath: string,
    context: { original: string; modified: string; toolId: string },
  ) => void;
  /** Override the secondary action button (opens the source by default) */
  onRevealFile?: (filePath: string) => void;
  /** Custom icon for the action button */
  revealIcon?: React.ReactElement;
  /** Custom tooltip for the action button */
  revealTooltip?: string;
}

export type TelemetryPage = 'chat' | 'manager' | 'task' | 'home' | 'deck_home' | 'draft' | 'reply';

export interface UrlPreviewOpenOptions {
  url: string;
  title?: string;
  routes?: Array<{ path: string; label: string }>;
  projectRef?: ProjectRef;
  workspacePath?: string;
}

export interface ManagerRollbackHistoryResetRequest {
  sessionId: string;
  viewId: string;
}

export interface ChatMessageContextValue {
  project: ProjectModel;
  session: SessionModel;
  workspace: WorkspaceModel;
  chatboxRef: React.RefObject<ChatboxController | null>;
  validatedFiles: Set<string>;
  validateFileReference: (filePath: string, projectPath: string) => void;
  handleFileClick: (
    filePath: string,
    lineNum?: number,
    lineNumEnd?: number,
    element?: HTMLElement,
  ) => void;
  /** When true, hides manager-irrelevant UI such as the indexing prompt */
  managerMode?: boolean;
  /** Manager session model for rendering task cards in the message flow */
  managerSession?: ManagerSessionModel;
  /** Per-session role name read from SOUL.md, overrides global personalizationStore.roleName */
  sessionRoleName?: string;
  /** Per-session avatar color read from SOUL.md, overrides global personalizationStore.avatarColor */
  sessionAvatarColor?: string;
  /** Per-session custom avatar read from SOUL.md, overrides global personalizationStore.customAvatar */
  sessionCustomAvatar?: string;
  /** Custom actions for FileToolBase (file_edit / file_write / apply_patch cards) */
  fileToolActions?: FileToolActions;
  /** Telemetry page identifier for distinguishing UI surfaces (manager / task / chat) */
  telemetryPage?: TelemetryPage;
  /** Optional surface-specific URL preview opener. Web Workbench injects this; Desktop falls back to its existing opener. */
  openUrlPreview?: (options: UrlPreviewOpenOptions) => void;
  /** Optional product-shell collector. Presentation remains owned by the shared My Creations card. */
  collectMyCreations?: (turn: ChatTurnData) => CreationItem[];
  /** Optional product-shell file opener for creation items. */
  openCreationFile?: (item: FileCreationItem) => void;
  /** Controls whether the Next Actions edit icon stays visible on mobile. */
  showNextActionEditOnMobile?: boolean;
  /** Surface hook fired after manager rollback refreshes its message history. */
  onManagerRollbackHistoryReset?: (request: ManagerRollbackHistoryResetRequest) => void;
}

export const ChatMessageContext = createContext<ChatMessageContextValue | null>(null);
