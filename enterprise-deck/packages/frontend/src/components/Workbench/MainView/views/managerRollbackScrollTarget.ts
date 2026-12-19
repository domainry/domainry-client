import type { ManagerRollbackHistoryResetRequest } from '@/components/ChatMessage/context/ChatMessageContext';

export function shouldApplyManagerRollbackScroll(
  request: ManagerRollbackHistoryResetRequest,
  current: ManagerRollbackHistoryResetRequest,
): boolean {
  return request.sessionId === current.sessionId && request.viewId === current.viewId;
}
