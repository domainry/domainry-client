import { matchesAssistantMsgId } from '@/models/TopicStore';

export interface ThreadOpenRequest {
  sessionId: string;
  parentMsgId: number;
  parentMsgKind?: 'task' | null;
  parentAssistantMsgId?: string | null;
  focusKey?: string;
}

interface ThreadOpenMatch {
  sessionId: string;
  parentMsgId: number;
  parentMsgKind?: 'task' | null;
  parentAssistantMsgId?: string | null;
}

const THREAD_OPEN_REQUEST_EVENT = 'verdent-thread-open-request';

const eventTarget = new EventTarget();
let pendingRequest: ThreadOpenRequest | null = null;

function matchesThreadKind(
  requestKind: 'task' | null | undefined,
  matchKind: 'task' | null | undefined,
): boolean {
  const normalizedRequestKind = requestKind ?? undefined;
  const normalizedMatchKind = matchKind ?? undefined;
  if (normalizedMatchKind === 'task') {
    return normalizedRequestKind === 'task' || normalizedRequestKind === undefined;
  }
  return normalizedRequestKind === normalizedMatchKind;
}

function matchesThreadOpenRequest(request: ThreadOpenRequest, match: ThreadOpenMatch): boolean {
  if (request.sessionId !== match.sessionId) return false;
  return (
    request.parentMsgId === match.parentMsgId &&
    matchesThreadKind(request.parentMsgKind, match.parentMsgKind) &&
    matchesAssistantMsgId(request.parentAssistantMsgId, match.parentAssistantMsgId)
  );
}

export function requestOpenThreadFromFeed(request: ThreadOpenRequest): void {
  pendingRequest = request;
  eventTarget.dispatchEvent(new Event(THREAD_OPEN_REQUEST_EVENT));
}

export function consumeMatchingThreadOpenRequest(
  match: ThreadOpenMatch,
): ThreadOpenRequest | null {
  if (!pendingRequest || !matchesThreadOpenRequest(pendingRequest, match)) return null;
  const request = pendingRequest;
  pendingRequest = null;
  return request;
}

export function subscribeThreadOpenRequests(listener: () => void): () => void {
  eventTarget.addEventListener(THREAD_OPEN_REQUEST_EVENT, listener);
  return () => {
    eventTarget.removeEventListener(THREAD_OPEN_REQUEST_EVENT, listener);
  };
}
