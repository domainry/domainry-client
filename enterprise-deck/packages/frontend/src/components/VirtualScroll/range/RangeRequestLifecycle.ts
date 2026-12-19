import type { VirtualRangeRequest, VirtualRangeRequestResult } from '../types';

export type RangeRequestLifecycleState =
  | { kind: 'idle' }
  | { kind: 'scheduled'; key: string; token: number; request: VirtualRangeRequest }
  | { kind: 'in-flight'; key: string; token: number; request: VirtualRangeRequest };

type RangeRequestDispatcher = (request: VirtualRangeRequest, token: number) => void;

export class RangeRequestLifecycle {
  private state: RangeRequestLifecycleState = { kind: 'idle' };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private nextToken = 1;

  constructor(private readonly dispatchDelayMs = 200) {}

  schedule(
    request: VirtualRangeRequest,
    dispatch: RangeRequestDispatcher,
    delayMs = this.dispatchDelayMs,
  ): void {
    const key = getRangeRequestKey(request);
    if (this.state.kind !== 'idle' && this.state.key === key) {
      if (this.state.kind === 'scheduled' && delayMs <= 0) {
        this.dispatchScheduledNow(dispatch);
      }
      return;
    }
    if (
      this.state.kind !== 'idle' &&
      getRangeRequestPriority(request) < getRangeRequestPriority(this.state.request)
    ) {
      return;
    }
    const token = this.nextToken++;

    this.clearScheduledTimer();
    this.state = { kind: 'scheduled', key, token, request };

    if (delayMs <= 0) {
      this.dispatchScheduledNow(dispatch);
      return;
    }

    this.timer = setTimeout(() => {
      this.dispatchScheduledNow(dispatch);
    }, delayMs);
  }

  completeIfCovered(loadedStart: number, loadedEnd: number): void {
    if (this.state.kind === 'idle') return;
    const { request } = this.state;
    if (request.start < loadedStart || request.end > loadedEnd) return;
    this.reset();
  }

  complete(token: number, result: VirtualRangeRequestResult): void {
    if (this.state.kind === 'idle') return;
    if (this.state.token !== token) return;
    if (result.status === 'covered') {
      this.reset();
      return;
    }
    this.reset();
  }

  reset(): void {
    this.clearScheduledTimer();
    this.state = { kind: 'idle' };
  }

  getState(): RangeRequestLifecycleState {
    return this.state;
  }

  private clearScheduledTimer(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
  }

  private dispatchScheduledNow(dispatch: RangeRequestDispatcher): void {
    if (this.state.kind !== 'scheduled') return;
    const { key, token, request } = this.state;
    this.clearScheduledTimer();
    this.state = { kind: 'in-flight', key, token, request };
    dispatch(request, token);
  }
}

export function getRangeRequestKey(request: VirtualRangeRequest): string {
  return `${request.reason}:${request.start}:${request.end}:${request.anchorKey ?? ''}`;
}

function getRangeRequestPriority(request: VirtualRangeRequest): number {
  return request.reason === 'gap' ? 2 : 1;
}
