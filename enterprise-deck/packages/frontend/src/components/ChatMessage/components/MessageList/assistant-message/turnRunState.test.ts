import { describe, expect, it } from 'vitest';

import {
  hasRenderableThinkingContent,
  isTurnActivelyStreaming,
  resolveTurnProcessStatus,
} from './turnRunState';

describe('turnRunState', () => {
  it('stops streaming immediately when the session starts stopping', () => {
    const input = {
      turnWip: true,
      sessionStatus: 'running' as const,
      sessionStopping: true,
      isActiveTurn: true,
      hasNewerPendingTurn: false,
    };

    expect(isTurnActivelyStreaming(input)).toBe(false);
    expect(resolveTurnProcessStatus(input)).toBe('stopped');
  });

  it('prioritizes a terminal turn result over a stale wip flag', () => {
    const input = {
      turnWip: true,
      turnResultStatus: 'stop' as const,
      sessionStatus: 'running' as const,
      sessionStopping: false,
      isActiveTurn: true,
      hasNewerPendingTurn: false,
    };

    expect(isTurnActivelyStreaming(input)).toBe(false);
    expect(resolveTurnProcessStatus(input)).toBe('stopped');
  });

  it('only treats a live, unresolved running turn as streaming', () => {
    expect(
      isTurnActivelyStreaming({
        turnWip: true,
        sessionStatus: 'running',
        sessionStopping: false,
        isActiveTurn: true,
        hasNewerPendingTurn: false,
      }),
    ).toBe(true);
  });

  it('keeps the active turn running when recovery temporarily clears wip', () => {
    expect(
      resolveTurnProcessStatus({
        turnWip: false,
        sessionStatus: 'running',
        sessionStopping: false,
        isActiveTurn: true,
        hasNewerPendingTurn: false,
      }),
    ).toBe('running');
  });

  it('does not mark historical or superseded turns as running', () => {
    const input = {
      turnWip: false,
      sessionStatus: 'running' as const,
      sessionStopping: false,
      hasNewerPendingTurn: false,
    };

    expect(resolveTurnProcessStatus({ ...input, isActiveTurn: false })).toBe('error');
    expect(
      resolveTurnProcessStatus({
        ...input,
        isActiveTurn: true,
        hasNewerPendingTurn: true,
      }),
    ).toBe('error');
  });

  it('preserves an explicit failure for the active turn', () => {
    expect(
      resolveTurnProcessStatus({
        turnWip: false,
        turnResultStatus: 'UNKNOWN_ERROR',
        sessionStatus: 'running',
        sessionStopping: false,
        isActiveTurn: true,
        hasNewerPendingTurn: false,
      }),
    ).toBe('error');
  });

  it('rejects empty thinking content while preserving visible text', () => {
    expect(hasRenderableThinkingContent(' \n\t ')).toBe(false);
    expect(hasRenderableThinkingContent('Checked the project structure.')).toBe(true);
  });
});
