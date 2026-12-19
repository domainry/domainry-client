import { personalizationStore } from '@/models/PersonalizationStore';
import type { SessionModel } from '@/models/SessionModel';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';

export type ManagerConfigSection =
  | 'identity_section'
  | 'skills_section'
  | 'plugin_section'
  | 'memory_soul_section';

export type ManagerConfigClickTarget =
  | 'tab'
  | 'edit_avatar'
  | 'manager_name_input'
  | 'user_name_input'
  | 'language_select'
  | 'identity_input'
  | 'skills_search'
  | 'add_skills'
  | 'skill_item'
  | 'delete_skill'
  | 'design'
  | 'find_skills'
  | 'create'
  | 'all_skills'
  | 'new_skills'
  | 'search_skills'
  | 'install_skill'
  | 'plugin_search'
  | 'add_plugins'
  | 'plugin_toggle'
  | 'install_plugin'
  | 'delete_plugin'
  | 'remotion'
  | 'chargebee'
  | 'shopify'
  | 'all_plugin'
  | 'memory_tab'
  | 'soul_tab'
  | 'memory_soul_edit'
  | 'save'
  | 'close';

interface ManagerConfigClickExt {
  pluginId?: string;
  pluginName?: string;
  toggleStatus?: 0 | 1;
  enabledCount?: number;
}

const getManagerDisplayName = (session: SessionModel): string =>
  personalizationStore.sessionRoleNameMap.has(session.id)
    ? personalizationStore.getSessionRoleName(session.id)
    : session.name;

export const logManagerConfigDisplay = (
  page: ManagerConfigSection,
  session: SessionModel,
  counts?: { installedCount?: number; pluginEnabledCount?: number },
): void => {
  try {
    const ext: Record<string, unknown> = {
      manager_id: session.id,
      manager_name: getManagerDisplayName(session),
      manager_session_id: session.id,
    };
    if (typeof counts?.installedCount === 'number') {
      ext.installed_count = counts.installedCount;
    }
    if (typeof counts?.pluginEnabledCount === 'number') {
      ext.plugin_enabled_count = counts.pluginEnabledCount;
    }
    telemetryService.log(LogEntry.managerConfig, {
      from: 'manager_config',
      page,
      type: 'display',
      ext,
    });
  } catch (error) {
    console.warn('Manager config telemetry error:', error);
  }
};

export const logManagerConfigClick = (
  page: ManagerConfigSection,
  target: ManagerConfigClickTarget,
  session: SessionModel,
  ext?: ManagerConfigClickExt,
): void => {
  try {
    const payloadExt: Record<string, unknown> = {
      manager_id: session.id,
      manager_name: getManagerDisplayName(session),
    };
    if (ext?.pluginId !== undefined) payloadExt.plugin_id = ext.pluginId;
    if (ext?.pluginName !== undefined) payloadExt.plugin_name = ext.pluginName;
    if (ext?.toggleStatus !== undefined) payloadExt.toggle_status = ext.toggleStatus;
    if (typeof ext?.enabledCount === 'number') payloadExt.enabled_count = ext.enabledCount;
    telemetryService.log(LogEntry.managerConfig, {
      from: 'manager_config',
      page,
      type: 'click',
      target,
      ext: payloadExt,
    });
  } catch (error) {
    console.warn('Manager config telemetry error:', error);
  }
};
