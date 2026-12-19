import { getChatTelemetryContext } from '@/components/Chatbox/logChatbox';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { buildBaseTelemetryExt } from '@/utils/telemetryUtils';

interface SideNavIndexLogContext {
  session: SessionModel;
  project: ProjectModel;
  workspace: WorkspaceModel;
  managerMode?: boolean;
}

export interface SideNavIndexTelemetry {
  indexId: string;
  indexNo: number;
  indexCount: number;
  currentScrollPercent: number;
  targetScrollPercent: number;
}

export const logSideNavIndex = async (
  type: 'display' | 'click',
  context: SideNavIndexLogContext,
  data: SideNavIndexTelemetry,
) => {
  try {
    const { from } = getChatTelemetryContext(context.session);
    telemetryService.log(LogEntry.sideNavIndex, {
      from,
      page: context.managerMode ? 'manager' : 'worker',
      type,
      target: type === 'display' ? 'side_nav_index_hover' : 'side_nav_index_click',
      ext: {
        ...(await buildBaseTelemetryExt(context)),
        side: 'left',
        index_id: data.indexId,
        index_no: data.indexNo,
        index_count: data.indexCount,
        current_scroll_percent: data.currentScrollPercent,
        target_scroll_percent: data.targetScrollPercent,
      },
    });
  } catch (error) {
    console.warn('Side navigation index telemetry error:', error);
  }
};