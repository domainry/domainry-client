import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

export type ProjectSettingTarget =
  | 'basic_info'
  | 'project_rules'
  | 'workspace'

  | 'skills';

type ProjectSettingsSection = 'basic' | 'rules' | 'workspace' | 'skills';

const sectionToTarget: Record<ProjectSettingsSection, ProjectSettingTarget> = {
  basic: 'basic_info',
  rules: 'project_rules',
  workspace: 'workspace',
  skills: 'skills',
};

interface LogProjectSettingDisplayParams {
  activeSection: ProjectSettingsSection;
}

export const logProjectSettingDisplay = (params: LogProjectSettingDisplayParams) => {
  try {
    const target = sectionToTarget[params.activeSection] || 'basic_info';
    telemetryService.log(LogEntry.projectSetting, {
      page: 'project_setting',
      type: 'display',
      target,
    });
  } catch (error) {
    console.warn('Project setting telemetry error:', error);
  }
};
