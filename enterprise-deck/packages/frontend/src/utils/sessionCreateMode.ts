import type { UserMessageBody } from '@verdent/shared';

export type CreateSessionMode = 'normal' | 'plan' | 'manager' | 'longrun';
export type RuntimeMessageMode = NonNullable<UserMessageBody['mode']>;
export type ChatboxMessageMode = RuntimeMessageMode | 'longrun';

export function normalizeLongRunModeForRuntime(
  mode: ChatboxMessageMode | undefined,
): RuntimeMessageMode | undefined {
  if (mode !== 'longrun') {
    return mode as RuntimeMessageMode | undefined;
  }

  return 'normal';
}

export function normalizeMessageForRuntime<T extends UserMessageBody>(message: T): T {
  const mode = normalizeLongRunModeForRuntime(message.mode as ChatboxMessageMode | undefined);
  if (mode === message.mode) {
    return message;
  }

  return {
    ...message,
    mode,
  };
}

export function getCreateSessionModeFromMessage(
  _message: UserMessageBody,
): CreateSessionMode | undefined {
  return undefined;
}
