import { describe, expect, it } from 'vitest';

import {
  resolveDefaultManagerMainRouteFromState,
  resolveDefaultManagerRouteFromState,
} from './managerRouteResolution';

describe('resolveDefaultManagerRouteFromState', () => {
  it('returns loading while the manager workspace is not ready', () => {
    expect(
      resolveDefaultManagerRouteFromState({
        workspaceReady: false,
        sessionIds: ['session-a'],
        initialActiveSessionId: 'session-a',
      }),
    ).toBeNull();
  });

  it('prefers the backend initial active session when it exists', () => {
    expect(
      resolveDefaultManagerRouteFromState({
        workspaceReady: true,
        sessionIds: ['session-a', 'session-b'],
        initialActiveSessionId: 'session-b',
        selectedSessionId: 'session-a',
        recentSessionId: 'session-a',
      }),
    ).toEqual({ kind: 'manager-session', id: 'session-b' });
  });

  it('falls back to selected and recent sessions without producing an empty route', () => {
    expect(
      resolveDefaultManagerRouteFromState({
        workspaceReady: true,
        sessionIds: ['session-a'],
        initialActiveSessionId: 'missing-session',
        selectedSessionId: null,
        recentSessionId: 'session-a',
      }),
    ).toEqual({ kind: 'manager-session', id: 'session-a' });

    expect(
      resolveDefaultManagerRouteFromState({
        workspaceReady: true,
        sessionIds: [],
        initialActiveSessionId: null,
        selectedSessionId: null,
        recentSessionId: null,
      }),
    ).toBeNull();
  });

  it('ignores active candidates excluded from manager session ids', () => {
    expect(
      resolveDefaultManagerRouteFromState({
        workspaceReady: true,
        sessionIds: ['manager-session'],
        initialActiveSessionId: 'channel-session',
        selectedSessionId: 'child-session',
        recentSessionId: 'manager-session',
      }),
    ).toEqual({ kind: 'manager-session', id: 'manager-session' });
  });

  it('falls back to new-task when no manager session can be resolved', () => {
    expect(
      resolveDefaultManagerMainRouteFromState({
        workspaceReady: true,
        sessionIds: [],
        initialActiveSessionId: null,
        selectedSessionId: null,
        recentSessionId: null,
      }),
    ).toEqual({ kind: 'new-task' });
  });
});
