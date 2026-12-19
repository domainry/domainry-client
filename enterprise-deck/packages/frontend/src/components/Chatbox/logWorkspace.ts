import { WorkspaceModel } from '@/models/WorkspaceModel';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

export type WorkspaceTarget =
  | 'create_workspace'
  | 'new_workspace_top'
  | 'new_workspace_home_list'
  | 'new_workspace_panel'
  | 'workspace_list'
  | 'workspace_delete_top'
  | 'workspace_delete_left'
  | 'workspace_delete_panel'
  | 'workspace_action'
  | 'drag_to_move';

export interface LogWorkspaceParams {
  target: WorkspaceTarget;
  page?: string;
  workspace?: WorkspaceModel;
  workspaceName?: string;
  fromBranch?: string;
  hasScript?: boolean;
  workspaceActionName?: 'archive' | 'unarchive' | 'rebase_to' | 'up_to_date_with' | 'create_pr';
}

export const logWorkspace = (params: LogWorkspaceParams) => {
  try {
    telemetryService.log(LogEntry.createWorkspace, {
      from: 'home',
      page: params.page ?? 'project',
      type: 'click',
      target: params.target,
      ext: {
        workspace: params.workspace?.path || '',
        workspace_name: params.workspaceName || params.workspace?.name || '',
        from_branch: params.fromBranch || '',
        has_script: !!params.hasScript,
        workspace_action_name: params.workspaceActionName || '',
      },
    });
  } catch (error) {
    console.warn('Workspace telemetry error:', error);
  }
};
