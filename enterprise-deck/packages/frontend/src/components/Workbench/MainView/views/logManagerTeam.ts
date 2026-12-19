import { personalizationStore } from '@/models/PersonalizationStore';
import type { SessionModel } from '@/models/SessionModel';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';

export type ManagerTeamClickTarget =
  | 'new_manager'
  | 'new_blank_manager'
  | 'inherit_from_existing_manager'
  | 'configure'
  | 'more_menu'
  | 'duplicate_manager'
  | 'delete_manager';

interface ManagerInfo {
  manager_id: string;
  manager_name: string;
  manager_session_id: string;
}

const getManagerDisplayName = (session: SessionModel): string =>
  personalizationStore.sessionRoleNameMap.has(session.id)
    ? personalizationStore.getSessionRoleName(session.id)
    : session.name;

const toManagerInfo = (session: SessionModel): ManagerInfo => ({
  manager_id: session.id,
  manager_name: getManagerDisplayName(session),
  manager_session_id: session.id,
});

/**
 * Manager Team 页面点击埋点（点位 141）。
 * `fromSession` 仅在 target 为 `inherit_from_existing_manager` 时传入，
 * 用于记录被继承的来源 manager。
 */
export const logManagerTeamClick = (
  target: ManagerTeamClickTarget,
  session?: SessionModel,
  fromSession?: SessionModel,
): void => {
  try {
    const ext: Record<string, unknown> = session
      ? { ...toManagerInfo(session) }
      : { manager_id: '', manager_name: '', manager_session_id: '' };
    if (fromSession) {
      ext.from_manager_info = toManagerInfo(fromSession);
    }
    telemetryService.log(LogEntry.managerTeam, {
      from: 'manager',
      page: 'manager_team',
      type: 'click',
      target,
      ext,
    });
  } catch (error) {
    console.warn('Manager Team telemetry error:', error);
  }
};
