import { LogEntry } from '../LogEntry';
import { telemetryService } from '../TelemetryService';

type CreateProjectModalClickTarget = 'create_project' | 'close' | 'cancal';

interface CreateProjectModalTelemetryInfo {
  projectName?: string;
  projectType?: 'local' | 'cloud';
}

function buildExt(info: CreateProjectModalTelemetryInfo = {}) {
  return {
    project_name: info.projectName?.trim() ?? '',
    ...(info.projectType ? { project_type: info.projectType } : {}),
  };
}

function logSafely(send: () => void): void {
  try {
    send();
  } catch (error) {
    console.warn('Create project modal telemetry error:', error);
  }
}

export function logCreateProjectModalDisplay(
  info?: CreateProjectModalTelemetryInfo,
): void {
  logSafely(() => {
    telemetryService.log(LogEntry.createProjectModal, {
      from: 'no_project_dialog',
      page: 'no_project_dialog_chat',
      type: 'display',
      target: 'create_project_modal',
      ext: buildExt(info),
    });
  });
}

export function logCreateProjectModalClick(
  target: CreateProjectModalClickTarget,
  info?: CreateProjectModalTelemetryInfo,
): void {
  logSafely(() => {
    telemetryService.log(LogEntry.createProjectModal, {
      from: 'no_project_dialog',
      page: 'no_project_dialog_chat',
      type: 'click',
      target,
      ext: buildExt(info),
    });
  });
}
