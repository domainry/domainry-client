import type { ChatTurnData } from '@verdent/shared';
import { ipcService } from './IPCService';

type PendingThreadTurnsRequest = {
  resolve: (turns: ChatTurnData[]) => void;
  reject: (error: unknown) => void;
};

const pendingBySession = new Map<
  string,
  Map<number, PendingThreadTurnsRequest[]>
>();
let flushScheduled = false;

export function getThreadTurnsBatched(
  sessionId: string,
  parentMsgId: number,
): Promise<ChatTurnData[]> {
  const request = new Promise<ChatTurnData[]>((resolve, reject) => {
    let sessionRequests = pendingBySession.get(sessionId);
    if (!sessionRequests) {
      sessionRequests = new Map();
      pendingBySession.set(sessionId, sessionRequests);
    }
    const parentRequests = sessionRequests.get(parentMsgId) ?? [];
    parentRequests.push({ resolve, reject });
    sessionRequests.set(parentMsgId, parentRequests);
  });

  if (!flushScheduled) {
    flushScheduled = true;
    queueMicrotask(flushPendingThreadTurns);
  }
  return request;
}

function flushPendingThreadTurns(): void {
  flushScheduled = false;
  const batches = [...pendingBySession.entries()];
  pendingBySession.clear();

  for (const [sessionId, sessionRequests] of batches) {
    const parentMsgIds = [...sessionRequests.keys()];
    void ipcService.sessions
      .getThreadTurnsBatch(sessionId, parentMsgIds)
      .then(results => {
        const turnsByParent = new Map(
          results.map(result => [result.parentMsgId, result.turns] as const),
        );
        for (const [parentMsgId, requests] of sessionRequests) {
          const turns = turnsByParent.get(parentMsgId) ?? [];
          for (const request of requests) {
            request.resolve(turns);
          }
        }
      })
      .catch(error => {
        for (const requests of sessionRequests.values()) {
          for (const request of requests) {
            request.reject(error);
          }
        }
      });
  }
}
