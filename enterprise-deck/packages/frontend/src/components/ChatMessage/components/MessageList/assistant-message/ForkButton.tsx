import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ForkIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import type { TurnBoundaryId } from '@verdent/shared';
import { useMemoizedFn } from 'ahooks';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { toastController } from '@/components/Toast';
import { appController } from '../../../../../models/AppController';
import type { ProjectSourceKind } from '../../../../../models/projectSource';
import type { WorkspaceModel } from '../../../../../models/WorkspaceModel';
import { workbenchModel } from '../../../../Workbench/WorkbenchModel';
import { logConvFinish } from './logConvFinish';

interface ForkButtonProps {
  sessionId: string;
  messageId?: TurnBoundaryId;
  workspace: WorkspaceModel;
  managerSessionId?: string;
  isDisabled?: boolean;
}

export const ForkButton = observer(({
  sessionId,
  messageId,
  workspace,
  isDisabled,
}: ForkButtonProps) => {
  useLingui();
  const [isForking, setIsForking] = useState(false);
  const webMode = false;

  const project = appController.getProjectByRef({
    source: workspace.runtime.source,
    projectId: workspace.projectId,
  });

  const openProjectTask = useMemoizedFn(
    (payload: {
      projectId: number;
      projectSource: ProjectSourceKind;
      taskId: string;
      workspaceId: string;
    }) => {

      workbenchModel.openProjectTaskRoute(payload);
    },
  );

  const handleForkToCurrentWorkspace = useMemoizedFn(async () => {
    if (isForking || !messageId) return;
    setIsForking(true);

    const session = workspace.findSessionById(sessionId) ?? null;
    logConvFinish('duplicate_current_workspace', { session, project, workspace });

    try {
      if (session?.multiModelKey && session?.parentSessionId && project) {
        // Multi-model child session: fork to anchor workspace
        const anchorWorkspace = project.workspaces.find(ws =>
          ws.sessions.some(s => s.id === session.parentSessionId),
        );
        if (anchorWorkspace) {
          const sessionData = await workspace.transport.sessions.forkToWorkspace(
            sessionId,
            messageId,
            anchorWorkspace.id,
          );
          anchorWorkspace.addSession(sessionData);
          anchorWorkspace.selectSession(sessionData.id);
          project.selectWorkspace(anchorWorkspace.id);
          project.selectSession(sessionData.id);
          openProjectTask({
            projectId: project.id,
            projectSource: project.sourceKind,
            taskId: sessionData.id,
            workspaceId: anchorWorkspace.id,
          });
          return;
        }
      }

      const forkedSession = await workspace.forkSession(sessionId, messageId);
      if (forkedSession) {
        openProjectTask({
          projectId: workspace.projectId,
          projectSource: workspace.runtime.source,
          taskId: forkedSession.id,
          workspaceId: workspace.id,
        });
      }
    } catch (error) {
      toastController.error({ title: t`Duplicate failed`, error });
    } finally {
      setIsForking(false);
    }
  });

  return (
    <IconButton
      icon={<ForkIcon />}
      tooltip={isForking ? t`Duplicating…` : t`Duplicate task up to this message`}
      size='sm'
      className='!rounded-[6px] !text-black-clear-45-v2'
      isDisabled={isDisabled || isForking || !messageId}
      onPress={handleForkToCurrentWorkspace}
    />
  );
});
