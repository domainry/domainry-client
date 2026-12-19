import { resolveFeedLocateCompletion } from './resolveFeedLocateCompletion';
import { resolveFeedLocateStep } from './resolveFeedLocateStep';
import type { FeedLocateRequest, FeedLocateResult, UseFeedLocateExecutionOptions } from './types';

type DomWaitKind = 'target' | 'search-range';
type FeedLocateFailureReason = Extract<FeedLocateResult, { status: 'failed' }>['reason'];

interface PendingFeedLocate {
  key: number;
  generation: number;
  launched: boolean;
  occurrenceCorrectionCommitted: boolean;
  domWaitKind: DomWaitKind | null;
  frame: number | null;
}

export type FeedLocateControllerFacts<Request extends FeedLocateRequest = FeedLocateRequest> =
  UseFeedLocateExecutionOptions<Request>;

export class FeedLocateController<Request extends FeedLocateRequest = FeedLocateRequest> {
  private facts: FeedLocateControllerFacts<Request> | null = null;
  private pending: PendingFeedLocate | null = null;
  private domObserver: MutationObserver | null = null;
  private generation = 0;
  private settledKey: number | null = null;

  updateFacts(facts: FeedLocateControllerFacts<Request>): void {
    const previousKey = this.facts?.request?.key;
    const nextKey = facts.request?.key;
    this.facts = facts;

    if (!facts.request) {
      this.clearPending();
      this.settledKey = null;
      return;
    }

    if (facts.request.key === this.settledKey) {
      return;
    }

    if (!this.pending || previousKey !== nextKey || this.pending.key !== nextKey) {
      this.startRequest(facts.request);
      return;
    }

    this.scheduleControllerTick(facts.request, this.pending.generation);
  }

  dispose(): void {
    this.clearPending();
    this.facts = null;
  }

  private startRequest(request: Request): void {
    this.clearPending();
    this.generation += 1;
    this.pending = {
      key: request.key,
      generation: this.generation,
      launched: false,
      occurrenceCorrectionCommitted: false,
      domWaitKind: null,
      frame: null,
    };
    this.scheduleControllerTick(request, this.generation);
  }

  private clearPending(): void {
    if (this.pending) {
      this.cancelFrame(this.pending);
    }
    this.disconnectDomObserver();
    this.pending = null;
    this.generation += 1;
  }

  private cancelFrame(pending: PendingFeedLocate): void {
    if (pending.frame === null) return;
    window.cancelAnimationFrame(pending.frame);
    pending.frame = null;
  }

  private disconnectDomObserver(): void {
    this.domObserver?.disconnect();
    this.domObserver = null;
  }

  private settleRequest(request: Request, generation: number, result: FeedLocateResult): void {
    const pending = this.pending;
    if (!pending || pending.key !== request.key || pending.generation !== generation) return;
    this.cancelFrame(pending);
    this.disconnectDomObserver();
    this.pending = null;
    this.generation += 1;
    this.settledKey = request.key;
    const facts = this.facts;
    if (result.status === 'completed') {
      facts?.onComplete?.(result);
    } else {
      facts?.onFailed?.(result);
    }
  }

  private failRequest(
    request: Request,
    generation: number,
    reason: FeedLocateFailureReason,
  ): void {
    this.settleRequest(request, generation, {
      key: request.key,
      status: 'failed',
      reason,
    });
  }

  private scheduleControllerTick(request: Request, generation: number): boolean {
    const pending = this.pending;
    if (!pending || pending.key !== request.key || pending.generation !== generation) return false;
    if (pending.frame !== null) return true;
    pending.frame = window.requestAnimationFrame(() => {
      const latestPending = this.pending;
      if (
        !latestPending ||
        latestPending.key !== request.key ||
        latestPending.generation !== generation
      ) {
        return;
      }
      latestPending.frame = null;
      this.driveLatest(generation);
    });
    return true;
  }

  private observeDomReadiness(
    request: Request,
    generation: number,
    waitKind: DomWaitKind,
  ): boolean {
    const pending = this.pending;
    if (!pending || pending.key !== request.key || pending.generation !== generation) return false;
    if (pending.domWaitKind === waitKind) return true;
    pending.domWaitKind = waitKind;
    if (this.domObserver) return true;
    if (typeof MutationObserver === 'undefined') return false;

    const scroller = document.getElementById(this.facts?.scrollerId ?? '');
    if (!scroller) return false;

    this.domObserver = new MutationObserver(() => {
      this.scheduleControllerTick(request, generation);
    });
    this.domObserver.observe(scroller, { childList: true, characterData: true, subtree: true });
    return true;
  }

  private driveLatest(generation: number): void {
    const request = this.facts?.request;
    if (!request) return;
    this.drive(request, generation);
  }

  private drive(request: Request, generation: number): void {
    const facts = this.facts;
    const pending = this.pending;
    if (
      !facts ||
      !pending ||
      pending.key !== request.key ||
      pending.generation !== generation
    ) {
      return;
    }

    const isIndexLoaded = request.index >= facts.loadedStart && request.index < facts.loadedEnd;
    const completionAttempt =
      facts.isSettled
        ? resolveFeedLocateCompletion({
            scrollerId: facts.scrollerId,
            request,
            windowStart: facts.windowStart,
            windowEnd: facts.windowEnd,
          })
        : null;
    const decision = resolveFeedLocateStep({
      request,
      launched: pending.launched,
      occurrenceCorrectionCommitted: pending.occurrenceCorrectionCommitted,
      isSettled: facts.isSettled,
      isIndexLoaded,
      currentScrollTop: readScrollerScrollTop(facts.scrollerId),
      completionAttempt,
    });

    switch (decision.kind) {
      case 'launch-turn-locate':
        pending.launched = true;
        facts.locateToIndex(request.index, request.scroll);
        this.scheduleControllerTick(request, generation);
        return;
      case 'complete':
        this.settleRequest(request, generation, { key: request.key, status: 'completed' });
        return;
      case 'wait-window':
        return;
      case 'wait-search-range':
        if (this.observeDomReadiness(request, generation, 'search-range')) return;
        this.failRequest(request, generation, 'search-range-not-rendered');
        return;
      case 'wait-target':
        if (this.observeDomReadiness(request, generation, 'target')) return;
        this.failRequest(request, generation, 'target-not-rendered');
        return;
      case 'commit-occurrence-correction':
        pending.occurrenceCorrectionCommitted = true;
        facts.requestOccurrenceCorrection(decision.scrollTop);
        this.scheduleControllerTick(request, generation);
        return;
      case 'fail':
        this.failRequest(request, generation, decision.reason);
        return;
    }
  }
}

function readScrollerScrollTop(scrollerId: string): number | null {
  return document.getElementById(scrollerId)?.scrollTop ?? null;
}
