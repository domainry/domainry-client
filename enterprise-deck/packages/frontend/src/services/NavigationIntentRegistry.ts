import { splitTextToParagraphs } from '@/components/RichTextEditor/textUtils';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionLayoutModel } from '@/models/SessionLayoutModel';
import { createTabContextFromProject } from '@/utils/createTabContext';
import type { ProjectWindowNavigationIntent } from '@verdent/shared';

export interface NavigationIntentContext {
  layout: SessionLayoutModel;
  project: ProjectModel;
  sessionId?: string;
}

type NavigationIntentType = ProjectWindowNavigationIntent['type'];
type NavigationIntentOfType<T extends NavigationIntentType> = Extract<
  ProjectWindowNavigationIntent,
  { type: T }
>;
type IntentHandler<T extends ProjectWindowNavigationIntent = ProjectWindowNavigationIntent> = (
  ctx: NavigationIntentContext,
  intent: T,
) => void | Promise<void>;
type IntentHandlerMap = {
  [K in NavigationIntentType]: IntentHandler<NavigationIntentOfType<K>>;
};

const handlers = new Map<NavigationIntentType, IntentHandler>();
let defaultHandlersRegistered = false;

function escapeShellPath(path: string): string {
  return path.replace(/'/g, `'\\''`);
}

export function registerNavigationIntent<T extends NavigationIntentType>(
  type: T,
  handler: IntentHandler<NavigationIntentOfType<T>>,
): void {
  handlers.set(type, handler as IntentHandler);
}

const defaultHandlers: IntentHandlerMap = {
  file: (ctx, intent) => {
    void ctx.layout.openFileEditorTab(intent.filePath, intent.lineNumber, intent.lineNumberEnd);
  },
  incrementalDiff: (ctx, intent) => {
    void ctx.layout.openIncrementalDiffInEditor({
      filePath: intent.filePath,
      original: intent.original,
      modified: intent.modified,
      label: intent.label,
      uniqueId: intent.uniqueId,
    });
  },
  changes: (ctx, intent) => {
    if (!ctx.sessionId) {
      return;
    }

    const context = createTabContextFromProject(ctx.project);
    void ctx.layout.openChangesInEditor(
      ctx.sessionId,
      context,
      intent.fromCheckpointId,
      intent.toCheckpointId,
      intent.targetFile,
      intent.targetLine,
      intent.displayName,
      intent.targetLineEnd,
    );
  },
  markdownPreview: (ctx, intent) => {
    void ctx.layout.openMarkdownPreviewTab(intent.filePath, intent.displayName);
  },
  panel: (ctx, intent) => {
    ctx.layout.openPanelByType(intent.panelType);
    if (intent.leftSidebarTab) {
      ctx.layout.setLeftSidebarActiveTab(intent.leftSidebarTab);
    }
    if (intent.detailPanelTab) {
      ctx.layout.setDetailPanelActiveTab(intent.detailPanelTab);
    }
  },
  gitDiff: (ctx, intent) => {
    ctx.layout.openPanelByType('leftPanel');
    ctx.layout.setLeftSidebarActiveTab('git');
    const context = createTabContextFromProject(ctx.project);
    void ctx.layout.openGitDiffInEditor(
      intent.filePath,
      intent.staged,
      context,
      intent.gitWorkingDir,
    );
  },
  plan: (ctx, intent) => {
    void ctx.layout.openPlanEditorTab({
      toolReqId: intent.toolReqId,
      sessionId: ctx.sessionId || '',
      markdown: intent.markdown,
      editable: intent.editable,
      title: intent.title,
      workspaceId: intent.workspaceId,
      projectId: intent.projectId,
      workingDir: intent.workingDir,
    });
  },
  subagent: (ctx, intent) => {
    void ctx.layout.openSubagentEditorTab({
      toolReqId: intent.toolReqId,
      sessionId: intent.sessionId,
      subagentName: intent.subagentName,
      workingTree: intent.workingTree,
      scene: intent.scene,
    });
  },
  terminalCommand: (ctx, intent) => {
    if (!ctx.sessionId) {
      return;
    }

    const workspace = ctx.project.findWorkspaceBySessionId(ctx.sessionId);
    const terminalGroup = workspace?.terminalGroup;
    if (!workspace || !terminalGroup) {
      return;
    }

    workspace.layout.setTerminalVisible(true);

    const terminal = terminalGroup.createAndActiveTerminal();

    if (terminal) {
      const scopedCommand = `cd '${escapeShellPath(workspace.path)}' && ${intent.command}`;
      const command = `${scopedCommand}\r`;
      const writeCommand = () => {
        terminal.write(command);
      };

      if (terminal.connected) {
        requestAnimationFrame(writeCommand);
      } else {
        terminal.events.once('connected', writeCommand);
      }
    }
  },
  injectPrompt: (ctx, intent) => {
    if (!ctx.sessionId || !intent.text.trim()) return;

    ctx.layout.openPanelByType('chatbox');

    const session = ctx.project.sessionByIdMap.get(ctx.sessionId);
    if (!session) return;

    session.chatboxData.cacheDraft(
      splitTextToParagraphs(intent.text),
      session.chatboxData.draftImages,
    );
    session.chatboxData.focus();
  },
};

export function registerAllNavigationIntentHandlers(): void {
  if (defaultHandlersRegistered) {
    return;
  }

  const entries = Object.entries(defaultHandlers) as Array<[NavigationIntentType, IntentHandler]>;

  for (const [type, handler] of entries) {
    registerNavigationIntent(type, handler);
  }

  defaultHandlersRegistered = true;
}

export async function dispatchNavigationIntent(
  ctx: NavigationIntentContext,
  intent: ProjectWindowNavigationIntent,
): Promise<void> {
  registerAllNavigationIntentHandlers();

  const handler = handlers.get(intent.type) as IntentHandler<typeof intent> | undefined;
  if (!handler) {
    console.warn(
      `[NavigationIntentRegistry] No handler registered for intent type: ${intent.type}`,
    );
    return;
  }

  await handler(ctx, intent);
}
