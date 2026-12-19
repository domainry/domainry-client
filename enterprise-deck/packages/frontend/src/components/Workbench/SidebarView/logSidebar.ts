import { appController } from '../../../models/AppController';
import { telemetryService } from '../../../services/TelemetryService';
import { LogEntry } from '../../../services/LogEntry';

function getSidebarExt() {
  const managerSession = appController.managerSession;
  const session = managerSession.session;
  const selectedChannel = managerSession.selectedGatewayChannel;

  const activeProject = appController.activeProject;
  const activeWorkspace = activeProject?.activeWorkspace;
  const activeTaskSession = activeProject?.activeSession;

  return {
    manager_info: {
      name: session?.name ?? '',
      session_id: session?.id ?? '',
      channel: selectedChannel?.channelType ?? 'manager',
    },
    project_info: {
      project_name: activeProject?.name ?? '',
      task_name: activeTaskSession?.name ?? '',
      session_id: activeTaskSession?.id ?? '',
      worktree_name: activeWorkspace?.name ?? '',
      worktree_id: activeWorkspace?.id ?? '',
    },
  };
}

export const logSidebarDisplay = () => {
  try {
    const payload = {
      from: 'manager',
      page: 'left_sidebar',
      type: 'display',
    } as const;
    telemetryService.log(LogEntry.sidebarPanel, payload);
  } catch (error) {
    console.warn('Sidebar panel telemetry error:', error);
  }
};

export const logSidebarClick = (params: { target?: string } & Record<string, unknown>) => {
  try {
    const { target, ...rest } = params;
    const payload = {
      from: 'manager',
      page: 'left_sidebar',
      type: 'click',
      target,
      ext: {
        ...getSidebarExt(),
        ...rest,
      },
    } as const;
    telemetryService.log(LogEntry.sidebarPanel, payload);
  } catch (error) {
    console.warn('Sidebar panel telemetry error:', error);
  }
};
