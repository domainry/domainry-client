import { PENDING_PROJECT_ID } from './projectTaskPending';
import type { MainRoute, MainRouteOf } from './types';

type NewTaskProjectPayload = Omit<MainRouteOf<'new-task'>, 'kind'>;

interface NewTaskRouteModel {
  readonly activeMainRoute: MainRoute;
  openMain(kind: 'new-task', payload: NewTaskProjectPayload): void;
}

export function resolveNewTaskProjectPayload(route: MainRoute): NewTaskProjectPayload {
  if (route.kind !== 'project-task' || route.projectId === PENDING_PROJECT_ID) return {};

  return {
    projectId: route.projectId,
    workspaceId: route.workspaceId,
    projectSource: route.projectSource,
  };
}

export function openNewTaskFromCurrentRoute(model: NewTaskRouteModel): void {
  model.openMain('new-task', resolveNewTaskProjectPayload(model.activeMainRoute));
}
