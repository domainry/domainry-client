import type { QueuedMessage } from '@verdent/shared';

export function shouldShowQueuedMessageUnsentDot(
  status: QueuedMessage['status'],
  isSessionIdle: boolean,
  hasPendingPickup: boolean,
): boolean {
  return status === 'failed' && isSessionIdle && !hasPendingPickup;
}
