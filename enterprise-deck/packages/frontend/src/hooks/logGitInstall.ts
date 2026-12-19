import { telemetryService } from '../services/TelemetryService';
import { LogEntry } from '../services/LogEntry';

export type GitInstallPage = 'home' | 'project';

export type GitInstallTarget = 'git_install' | 'install_git' | 'git_installing' | 'git_installed';

export interface LogGitInstallParams {
  page: GitInstallPage;
  target: GitInstallTarget;
  duration?: number;
  installRes?: 'success' | 'fail';
  errorMessage?: string;
}

export const logGitInstall = (params: LogGitInstallParams) => {
  try {
    const { page, target, duration, installRes, errorMessage } = params;

    if (target === 'git_installing' && duration !== undefined) {
      telemetryService.log(LogEntry.gitInstall, {
        page,
        type: 'duration',
        target,
        duration,
      });
    } else if (target === 'git_installed') {
      telemetryService.log(LogEntry.gitInstall, {
        page,
        type: 'display',
        target,
        ext: {
          install_res: installRes || 'fail',
          error_message: errorMessage || '',
        },
      });
    } else if (target === 'install_git') {
      telemetryService.log(LogEntry.gitInstall, {
        page,
        type: 'click',
        target,
      });
    } else {
      telemetryService.log(LogEntry.gitInstall, {
        page,
        type: 'display',
        target,
      });
    }
  } catch (error) {
    console.warn('Git install telemetry error:', error);
  }
};
