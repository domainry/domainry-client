import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import type { ProjectModel } from '../../models/ProjectModel';
import type { SessionModel } from '../../models/SessionModel';

export type TaskMenuClickTarget =
  | 'pin'
  | 'mark_as_unread'
  | 'mark_as_read'
  | 'rename'
  | 'archive'
  | 'delete'
  | 'tags_selected'
  | 'create_new_tag'
  | 'delete_tag'
  | 'tag_filter';

interface TaskMenuExt {
  [key: string]: string | number | undefined;
  session_id: string;
  task_name: string;
  project_id: string | number;
  project_path: string;
  workspace_id: string;
  tag_name?: string;
}

function buildExt(
  session: SessionModel | null | undefined,
  project: ProjectModel,
  tagName?: string,
): TaskMenuExt {
  const ext: TaskMenuExt = {
    session_id: session?.id ?? '',
    task_name: session?.name ?? '',
    project_id: project.id,
    project_path: project.path ?? '',
    workspace_id: project.activeWorkspace?.id ?? '',
  };
  if (tagName !== undefined) {
    ext.tag_name = tagName;
  }
  return ext;
}

export function logTaskMenuDisplay(session: SessionModel, project: ProjectModel) {
  try {
    telemetryService.log(LogEntry.taskMenu, {
      page: 'chat',
      type: 'display',
      target: 'task_menu',
      ext: buildExt(session, project),
    });
  } catch (error) {
    console.warn('Task menu telemetry error:', error);
  }
}

export function logTaskMenuClick(
  target: TaskMenuClickTarget,
  session: SessionModel | null | undefined,
  project: ProjectModel,
  tagName?: string,
) {
  try {
    telemetryService.log(LogEntry.taskMenu, {
      page: 'chat',
      type: 'click',
      target,
      ext: buildExt(session, project, tagName),
    });
  } catch (error) {
    console.warn('Task menu telemetry error:', error);
  }
}

export function logTagFilterClick(project: ProjectModel, tagName: string) {
  try {
    const session = project.activeSession;
    telemetryService.log(LogEntry.tagFilter, {
      page: 'chat',
      type: 'click',
      target: 'tag_filter',
      ext: buildExt(session, project, tagName),
    });
  } catch (error) {
    console.warn('Task menu telemetry error:', error);
  }
}
