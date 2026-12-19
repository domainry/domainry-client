import type { PreviewTaskItem, PreviewTaskScript } from '@verdent/main/types';

import { appViewModel } from '../AppViewModel';
import { ipcService } from '../../services/IPCService';
import { appController } from '../../models/AppController';
import type { ProjectSourceKind } from '../../models/projectSource';
import { openProjectTarget, openSessionTarget } from '../../services/WindowNavigationService';
import { toastController } from '../Toast';

export interface TaskFlowScriptDeps {
  insertText?: (text: string) => void;
}

interface TaskFlowScriptContext {
  projectSource: ProjectSourceKind;
  projectId: number;
  sessionId?: string;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function getTaskFlowScriptIssue(script: PreviewTaskScript): string | null {
  switch (script.type) {
    case 'navigate_project':
      return isNonEmptyString(script.projectName)
        ? null
        : 'Missing projectName for navigate_project';
    case 'navigate_session':
    case 'show_diff':
      return isNonEmptyString(script.sessionId) ? null : `Missing sessionId for ${script.type}`;
    case 'inject_prompt':
      return isNonEmptyString(script.text) ? null : 'Missing text for inject_prompt';
    case 'execute':
      if (!isNonEmptyString(script.sessionId)) {
        return 'Missing sessionId for execute';
      }
      return isNonEmptyString(script.command) || isNonEmptyString(script.text)
        ? null
        : 'Missing command for execute';
    case 'brower':
      return isNonEmptyString(script.url) ? null : 'Missing url for brower';
    case 'view':
      return isNonEmptyString(script.url) ||
        isNonEmptyString(script.message) ||
        isNonEmptyString(script.text)
        ? null
        : 'Missing url or message for view';
    case 'alert':
      return isNonEmptyString(script.message) || isNonEmptyString(script.text)
        ? null
        : 'Missing message for alert';
    default:
      return 'Unsupported taskflow action';
  }
}

/**
 * Resolve project and session info for a task flow item.
 */
function resolveItemContext(item: Pick<PreviewTaskItem, 'id'>): TaskFlowScriptContext | undefined {
  const session = appController.sessionByIdMap.get(item.id);
  if (!session) return undefined;
  const project = appController.projectByIdMap.get(session.projectId);
  if (!project) return undefined;
  return { projectSource: project.sourceKind, projectId: project.id, sessionId: item.id };
}

function resolveScriptContext(
  item: Pick<PreviewTaskItem, 'id'> | null,
  script: PreviewTaskScript,
): TaskFlowScriptContext | undefined {
  if (script.sessionId) {
    const session = appController.sessionByIdMap.get(script.sessionId);
    if (session) {
      const project = appController.projectByIdMap.get(session.projectId);
      if (project) {
        return {
          projectSource: project.sourceKind,
          projectId: project.id,
          sessionId: session.id,
        };
      }
    }
  }

  if (item) {
    const itemContext = resolveItemContext(item);
    if (itemContext) {
      return itemContext;
    }
  }

  if (script.projectName) {
    const project = appController.projects.find(candidate => candidate.name === script.projectName);
    if (project) {
      return { projectSource: project.sourceKind, projectId: project.id };
    }
  }

  return undefined;
}

export function handleTaskFlowScript(
  item: Pick<PreviewTaskItem, 'id'> | null,
  script: PreviewTaskScript,
  deps: TaskFlowScriptDeps,
): void {
  const issue = getTaskFlowScriptIssue(script);
  if (issue) {
    toastController.warn({
      title: 'Task action unavailable',
      description: `${script.description || script.type}: ${issue}`,
    });
    return;
  }

  switch (script.type) {
    case 'navigate_project': {
      const ctx = resolveScriptContext(item, script);
      if (ctx?.sessionId) {
        void openSessionTarget({
          source: ctx.projectSource,
          projectId: ctx.projectId,
          sessionId: ctx.sessionId,
        });
      } else if (ctx) {
        void openProjectTarget(ctx.projectId);
      } else {
        toastController.warn({
          title: 'Task action unavailable',
          description: `Couldn’t resolve target project for ${script.description || script.type}`,
        });
      }
      break;
    }
    case 'navigate_session': {
      const ctx = resolveScriptContext(item, script);
      if (ctx?.sessionId) {
        appController.managerSession.embeddedSessionPane.openSessionRef({
          source: ctx.projectSource,
          projectId: ctx.projectId,
          sessionId: ctx.sessionId,
        });
        appViewModel.setActiveRightPanel('embedded', { persist: false });
      } else {
        toastController.warn({
          title: 'Task action unavailable',
          description: `Could not resolve the target task for ${script.description || script.type}`,
        });
      }
      break;
    }
    case 'show_diff': {
      const ctx = resolveScriptContext(item, script);
      if (!ctx?.sessionId) {
        toastController.warn({
          title: 'Task action unavailable',
          description: `Could not resolve the target task for ${script.description || script.type}`,
        });
        break;
      }
      void openSessionTarget(
        { source: ctx.projectSource, projectId: ctx.projectId, sessionId: ctx.sessionId },
        { type: 'changes' },
      );
      break;
    }
    case 'inject_prompt': {
      const ctx = resolveScriptContext(item, script);
      if (ctx?.sessionId && script.text) {
        void openSessionTarget(
          { source: ctx.projectSource, projectId: ctx.projectId, sessionId: ctx.sessionId },
          { type: 'injectPrompt', text: script.text },
        );
      } else if (script.text && deps.insertText) {
        deps.insertText(script.text);
      } else {
        toastController.warn({
          title: 'Task action unavailable',
          description: `Couldn’t inject prompt for ${script.description || script.type}`,
        });
      }
      break;
    }
    case 'execute': {
      const ctx = resolveScriptContext(item, script);
      if (!ctx?.sessionId) {
        toastController.warn({
          title: 'Task action unavailable',
          description: `Could not resolve the target task for ${script.description || script.type}`,
        });
        break;
      }
      const command = script.command || script.text;
      if (command) {
        void openSessionTarget(
          { source: ctx.projectSource, projectId: ctx.projectId, sessionId: ctx.sessionId },
          { type: 'terminalCommand', command },
        );
      }
      break;
    }
    case 'brower': {
      if (script.url) {
        void ipcService.file.openExternal(script.url);
      }
      break;
    }
    case 'view':
    case 'alert': {
      if (script.url) {
        void ipcService.file.openExternal(script.url);
        break;
      }
      const message = script.message ?? script.text;
      if (message) {
        toastController.info({ title: message });
      }
      break;
    }
  }
}
