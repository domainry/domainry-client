import type { SessionModel } from '../../models/SessionModel';

export type ManagerSummaryTaskSession = {
  session: SessionModel;
  projectName: string;
};

export function collectManagerSummaryScope({
  managerTaskSessions,
  managerSessionId,
  getProjectName,
}: {
  managerTaskSessions: readonly SessionModel[];
  managerSessionId: string;
  getProjectName: (projectId: number) => string;
}) {
  const taskSessions: ManagerSummaryTaskSession[] = [];
  const taskSessionIdByName = new Map<string, string>();

  for (const session of managerTaskSessions) {
    if (session.id === managerSessionId) continue;
    taskSessions.push({
      session,
      projectName: session.projectId != null ? getProjectName(session.projectId) : '',
    });
    if (!taskSessionIdByName.has(session.name)) {
      taskSessionIdByName.set(session.name, session.id);
    }
  }

  return { taskSessions, taskSessionIdByName };
}
