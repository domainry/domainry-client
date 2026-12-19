import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

export type ProjectDisplayTarget =
  | 'project_top_list'
  | 'project_chatbox_list'
  | 'project_panel_list';

export type ProjectClickTarget =
  | 'new_project_top'
  | 'new_project_chatbox'
  | 'new_project_panel'
  | 'search_project_top'
  | 'search_project_chatbox'
  | 'search_project_panel'
  | 'open_project_top'
  | 'open_project_chatbox'
  | 'open_project_panel'
  | 'delete_project_panel'
  | 'settings_project_top'
  | 'settings_project_panel';

export type TaskDisplayTarget = 'task_panel_list';

export type TaskClickTarget = 'open_task_panel' | 'delete_task_panel' | 'edit_task_panel';

export type ProjectSource = 'top' | 'chatbox' | 'panel';

const getProjectDisplayTarget = (source: ProjectSource): ProjectDisplayTarget => {
  const map: Record<ProjectSource, ProjectDisplayTarget> = {
    top: 'project_top_list',
    chatbox: 'project_chatbox_list',
    panel: 'project_panel_list',
  };
  return map[source];
};

const getProjectClickTarget = (
  action: 'new' | 'search' | 'open' | 'delete' | 'settings',
  source: ProjectSource,
): ProjectClickTarget => {
  const map: Record<string, ProjectClickTarget> = {
    new_top: 'new_project_top',
    new_chatbox: 'new_project_chatbox',
    new_panel: 'new_project_panel',
    search_top: 'search_project_top',
    search_chatbox: 'search_project_chatbox',
    search_panel: 'search_project_panel',
    open_top: 'open_project_top',
    open_chatbox: 'open_project_chatbox',
    open_panel: 'open_project_panel',
    delete_panel: 'delete_project_panel',
    settings_top: 'settings_project_top',
    settings_panel: 'settings_project_panel',
  };
  return map[`${action}_${source}`] || 'open_project_panel';
};

export const logHomeProjectDisplayBySource = (source: ProjectSource) => {
  logHomeProjectDisplay(getProjectDisplayTarget(source));
};

export const logHomeProjectClickBySource = (
  action: 'new' | 'search' | 'open' | 'delete' | 'settings',
  source: ProjectSource,
  projectName?: string,
) => {
  logHomeProjectClick(getProjectClickTarget(action, source), projectName);
};

export const logProjectSelectorOpen = (source: ProjectSource) => {
  logHomeProjectDisplayBySource(source);
  logHomeProjectClickBySource('search', source);
};

export const logProjectOpen = (source: ProjectSource, projectName?: string) => {
  logHomeProjectClickBySource('open', source, projectName);
};

export const logProjectNew = (source: ProjectSource) => {
  logHomeProjectClickBySource('new', source);
};

export const logHomeProjectDisplay = (target: ProjectDisplayTarget) => {
  try {
    telemetryService.log(LogEntry.home, {
      page: 'home',
      type: 'display',
      target,
    });
  } catch (error) {
    console.warn('Home telemetry error:', error);
  }
};

export const logHomeProjectClick = (target: ProjectClickTarget, projectName?: string) => {
  try {
    telemetryService.log(LogEntry.home, {
      page: 'home',
      type: 'click',
      target,
      ext: {
        project_name: projectName ?? '',
      },
    });
  } catch (error) {
    console.warn('Home telemetry error:', error);
  }
};

export const logHomeTaskDisplay = (target: TaskDisplayTarget) => {
  try {
    telemetryService.log(LogEntry.home, {
      page: 'home',
      type: 'display',
      target,
    });
  } catch (error) {
    console.warn('Home telemetry error:', error);
  }
};

export const logHomeTaskClick = (target: TaskClickTarget, taskName?: string) => {
  try {
    telemetryService.log(LogEntry.home, {
      page: 'home',
      type: 'click',
      target,
      ext: {
        task_name: taskName ?? '',
      },
    });
  } catch (error) {
    console.warn('Home telemetry error:', error);
  }
};

export const logManagerTaskGroupDisplay = (taskNum: number) => {
  try {
    telemetryService.log(LogEntry.taskCard, {
      from: 'manager',
      page: 'manager',
      type: 'display',
      ext: {
        task_num: taskNum,
      },
    });
  } catch (error) {
    console.warn('Manager task group display telemetry error:', error);
  }
};

export const logManagerTaskGroupClick = (sessionId: string) => {
  try {
    telemetryService.log(LogEntry.taskCard, {
      from: 'manager',
      page: 'manager',
      type: 'click',
      ext: {
        session_id: sessionId,
      },
    });
  } catch (error) {
    console.warn('Manager task group click telemetry error:', error);
  }
};

export type ManagerPanelPage =
  | 'left_panel'
  | 'manager'
  | 'projects'
  | 'ai2ui'
  | 'task'
  | 'scheduled_tasks';

export const logManagerPanelDisplay = (page: ManagerPanelPage) => {
  try {
    telemetryService.log(LogEntry.managerPanel, {
      from: 'manager',
      page,
      type: 'display',
    });
  } catch (error) {
    console.warn('Manager panel display telemetry error:', error);
  }
};

export const logManagerLeftPanelClick = (channels: string) => {
  try {
    telemetryService.log(LogEntry.managerPanel, {
      from: 'manager',
      page: 'left_panel',
      type: 'click',
      ext: {
        channels,
      },
    });
  } catch (error) {
    console.warn('Manager left panel click telemetry error:', error);
  }
};

export const logManagerProjectsClick = (ext: {
  project_name: string;
  session_id: string;
  session_status: string;
  channels: string;
}) => {
  try {
    telemetryService.log(LogEntry.managerPanel, {
      from: 'manager',
      page: 'projects',
      type: 'click',
      ext,
    });
  } catch (error) {
    console.warn('Manager projects click telemetry error:', error);
  }
};

export const logManagerPanelEmptyState = (ext: {
  project: string;
  workspace: string;
  session: string;
}) => {
  try {
    telemetryService.log(LogEntry.managerPanel, {
      from: 'manager',
      page: 'manager',
      type: 'display',
      target: 'manager_empty',
      ext,
    });
  } catch (error) {
    console.warn('Manager panel empty state telemetry error:', error);
  }
};

export type ManagerFailureReason =
  | 'ipc_timeout'
  | 'ipc_channel_closed'
  | 'empty_result'
  | 'handler_error'
  | 'unknown';

/**
 * Classify an unknown error thrown while talking to main-process IPC so we can
 * bucket failures in telemetry and tell transport issues from handler bugs.
 */
export const classifyManagerFailure = (error: unknown): ManagerFailureReason => {
  if (!error) return 'unknown';
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  const lower = message.toLowerCase();
  if (!lower) return 'handler_error';
  if (lower.includes('timeout') || lower.includes('timed out')) return 'ipc_timeout';
  if (
    lower.includes('channel closed') ||
    lower.includes('no handler registered') ||
    lower.includes('ipc channel')
  ) {
    return 'ipc_channel_closed';
  }
  return 'handler_error';
};

const truncateErrorMessage = (value: string): string =>
  value.length > 200 ? `${value.slice(0, 200)}...` : value;

/**
 * Telemetry for manager init() / createSession failures so we can measure the
 * distribution of failure reasons on production.
 */
export const logManagerFailure = (ext: {
  stage: 'init' | 'create_session' | 'ensure_ready';
  reason: ManagerFailureReason;
  retryAttempt?: number;
  errorName?: string;
  errorMessage?: string;
}) => {
  try {
    telemetryService.log(LogEntry.managerPanel, {
      from: 'manager',
      page: 'manager',
      type: 'display',
      target: 'manager_failure',
      ext: {
        ...ext,
        errorMessage: ext.errorMessage ? truncateErrorMessage(ext.errorMessage) : undefined,
      },
    });
  } catch (error) {
    console.warn('Manager failure telemetry error:', error);
  }
};
