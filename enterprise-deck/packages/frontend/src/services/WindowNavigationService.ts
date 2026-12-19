import { appController } from '@/models/AppController';
import type { SessionRef } from '@/models/projectSource';
import type { ProjectWindowNavigationIntent } from '@verdent/shared';
import { dispatchNavigationIntent } from './NavigationIntentRegistry';

function getNavigationContext(ref: SessionRef) {
  const targetProject = appController.getProjectByRef(ref);
  const layout = targetProject?.activeSessionLayout;
  if (!layout || !targetProject || appController.activeProject !== targetProject ||
    targetProject.activeSessionId !== ref.sessionId) {
    return null;
  }

  return {
    layout,
    project: targetProject,
    sessionId: ref.sessionId,
  };
}

async function dispatchProjectWindowNavigationIntent(
  ref: SessionRef,
  navigationIntent: ProjectWindowNavigationIntent | undefined,
  selectionRevision: number,
): Promise<void> {
  if (!navigationIntent) {
    return;
  }

  await new Promise<void>(resolve => {
    requestAnimationFrame(() => {
      const context = appController.isSessionSelectionCurrent(selectionRevision)
        ? getNavigationContext(ref)
        : null;
      if (!context) {
        resolve(undefined);
        return;
      }

      void dispatchNavigationIntent(context, navigationIntent).finally(() => {
        resolve(undefined);
      });
    });
  });
}

export async function openProjectTarget(projectId: number): Promise<void> {
  await appController.selectProject(projectId);
}

export async function openProjectTargetWithDraftGuard(projectId: number): Promise<boolean> {
  const confirmed = await appController.draftProject.hide();
  if (!confirmed) {
    return false;
  }

  await openProjectTarget(projectId);
  return true;
}

export async function openSessionTarget(
  ref: SessionRef,
  navigationIntent?: ProjectWindowNavigationIntent,
): Promise<void> {
  const revision = await appController.selectSessionRef(ref);
  if (revision === undefined) return;
  await dispatchProjectWindowNavigationIntent(ref, navigationIntent, revision);
}

export async function openSessionFileTarget(
  ref: SessionRef,
  filePath: string,
  lineNumber?: number,
  lineNumberEnd?: number,
): Promise<void> {
  await openSessionTarget(ref, {
    type: 'file',
    filePath,
    lineNumber,
    lineNumberEnd,
  });
}

export async function openSessionIncrementalDiffTarget(
  ref: SessionRef,
  navigationIntent: Extract<ProjectWindowNavigationIntent, { type: 'incrementalDiff' }>,
): Promise<void> {
  await openSessionTarget(ref, navigationIntent);
}
