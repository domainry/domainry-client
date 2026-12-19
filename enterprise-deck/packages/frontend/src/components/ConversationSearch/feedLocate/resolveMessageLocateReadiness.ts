import type { FeedLocateRequest } from './types';

export type MessageLocateReadiness =
  | { kind: 'ready' }
  | { kind: 'waiting-window' }
  | { kind: 'waiting-target' };

interface ResolveMessageLocateReadinessInput {
  scrollerId: string;
  request: FeedLocateRequest;
  windowStart: number;
  windowEnd: number;
}

export function resolveMessageLocateReadiness({
  scrollerId,
  request,
  windowStart,
  windowEnd,
}: ResolveMessageLocateReadinessInput): MessageLocateReadiness {
  if (request.index < windowStart || request.index >= windowEnd) {
    return { kind: 'waiting-window' };
  }
  const target = getFeedLocateTargetElement(scrollerId, request);
  if (!target) {
    return { kind: 'waiting-target' };
  }
  return { kind: 'ready' };
}

export function isFeedLocateTargetRendered(
  scrollerId: string,
  request: FeedLocateRequest,
): boolean {
  return getFeedLocateTargetElement(scrollerId, request) !== null;
}

export function getFeedLocateTargetElement(
  scrollerId: string,
  request: FeedLocateRequest,
): HTMLElement | null {
  const scroller = document.getElementById(scrollerId);
  if (!scroller) return null;
  if (request.turnKey) {
    return (
      Array.from(scroller.querySelectorAll<HTMLElement>('[data-turn-key]')).find(
        el => el.dataset.turnKey === request.turnKey,
      ) ?? null
    );
  }

  const messageId = request.messageId;
  const selector = `[data-user-message-id="${messageId}"], [data-status-message-id="${messageId}"], [data-feed-message-id="${messageId}"]`;
  return scroller.querySelector<HTMLElement>(selector);
}
