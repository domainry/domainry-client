type NewTaskQuickActionIntentListener = () => void;

interface NewTaskQuickActionIntent {
  actionId: string;
  groupId?: string;
}

let pendingQuickAction: NewTaskQuickActionIntent | undefined;
const listeners = new Set<NewTaskQuickActionIntentListener>();

export function requestNewTaskQuickAction(actionId: string, groupId?: string): void {
  pendingQuickAction = { actionId, groupId };
  for (const listener of listeners) listener();
}

export function consumeNewTaskQuickAction(): NewTaskQuickActionIntent | undefined {
  const intent = pendingQuickAction;
  pendingQuickAction = undefined;
  return intent;
}

export function subscribeToNewTaskQuickAction(
  listener: NewTaskQuickActionIntentListener,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
