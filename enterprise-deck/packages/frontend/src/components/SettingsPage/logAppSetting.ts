import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import type { SettingsSection } from './SettingsPageViewModel';

export type AppSettingTarget =
  | 'general'
  | 'domains'
  | 'models'
  | 'user_rules'
  | 'permissions'
  | 'subagent'
  | 'command'
  | 'mcp'
  | 'terminal'
  | 'editor'
  | 'diff'
  | 'lsp'
  | 'archive'
  | 'internal';

const sectionToTarget: Record<SettingsSection, AppSettingTarget> = {
  general: 'general',
  models: 'models',
  archive: 'archive',
  'user-rules': 'user_rules',
  permissions: 'permissions',
  subagent: 'subagent',
  skill: 'general',
  mcp: 'mcp',
  terminal: 'terminal',
  editor: 'editor',
  diff: 'diff',
  lsp: 'lsp',
  internal: 'internal',
  orchestration: 'general',
  'sub-agent': 'subagent',
  reviewer: 'models',
  'agent-personalization': 'general',
  proxy: 'general',
};

interface GeneralParams {
  appearance: 'light' | 'dark' | 'system';
  update_mode: 'auto_update' | 'check_on_startup' | 'manually_check';
}

const mapSectionToTarget = (section: SettingsSection): AppSettingTarget => {
  return sectionToTarget[section] || 'general';
};

const mapUpdateMode = (mode: string): GeneralParams['update_mode'] => {
  switch (mode) {
    case 'auto':
      return 'auto_update';
    case 'startup':
      return 'check_on_startup';
    case 'manual':
      return 'manually_check';
    default:
      return 'auto_update';
  }
};

const getThemeMode = (): GeneralParams['appearance'] => {
  const html = document.documentElement;
  if (html.classList.contains('dark')) return 'dark';
  if (html.classList.contains('light')) return 'light';
  return 'system';
};

interface LogAppSettingDisplayParams {
  activeSection: SettingsSection;
  updateMode?: string;
}

export const logAppSettingDisplay = (params: LogAppSettingDisplayParams) => {
  try {
    const target = mapSectionToTarget(params.activeSection);

    if (target === 'general') {
      telemetryService.log(LogEntry.appSetting, {
        page: 'app_setting',
        type: 'display',
        target,
        ext: {
          general_params: {
            appearance: getThemeMode(),
            update_mode: mapUpdateMode(params.updateMode ?? 'auto'),
          },
        },
      });
    } else {
      telemetryService.log(LogEntry.appSetting, {
        page: 'app_setting',
        type: 'display',
        target,
      });
    }
  } catch (error) {
    console.warn('App setting telemetry error:', error);
  }
};
