interface NewTaskProjectRouteModel {
  readonly isDetailOpen: boolean;
  openMain(kind: 'new-task', payload: Record<string, never>): void;
  toggleDetail(): void;
}

export function clearNewTaskProjectPreservingClosedDetail(
  model: NewTaskProjectRouteModel,
): void {
  const wasDetailOpen = model.isDetailOpen;

  model.openMain('new-task', {});

  // Switching from a project-scoped route to the default route restores the
  // default detail bucket. Do not let that restoration open a panel the user
  // had already closed before clearing the project.
  if (!wasDetailOpen && model.isDetailOpen) {
    model.toggleDetail();
  }
}
