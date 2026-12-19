import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/models/AppController', () => ({
  appController: {
    activeProject: {
      path: '/repo/project',
      activeWorkspace: { path: '/repo/workspace', type: 'base', id: 'workspace-1' },
      activeSession: {
        id: 'session-1',
        parentSessionId: undefined,
        lastTurn: { agentSessionId: 'conversation-1' },
        chatTurns: [
          {
            userMessage: {
              content: [],
              mode: 'normal',
              agentModel: 'example-adaptive-model',
              planModel: 'example-adaptive-model',
              thinkLevel: 0,
              effort: 'high',
              context_window_tokens: 200000,
            },
          },
        ],
      },
    },
    agentModels: [
      {
        key: 'example-adaptive-model',
        label: 'Example Adaptive Model',
        icon: 'openai',
        enabled: true,
        supportsAdaptiveThinking: true,
        effortLevels: [
          { level: 1, label: 'low' },
          { level: 2, label: 'medium' },
          { level: 3, label: 'high' },
        ],
        contextWindows: [
          { display: '200K', tokens: 200000 },
          { display: '1M', tokens: 1000000 },
        ],
      },
    ],
    managerSession: { session: undefined },
    settings: { autoGenerateCodeReview: false, smartSuggestionsEnabled: true },
    user: {
      currentContext: { type: 'team', teamId: 'team-1' },
      isEcoMode: false,
      canUseByok: true,
    },
  },
}));

function installMemoryStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  });
}

beforeEach(() => {
  installMemoryStorage();
});

import { buildModelSet, getSimpleTelemetryExt } from './telemetryUtils';

describe('model set usage tier', () => {
  it('omits the usage tier unless the caller explicitly requests it', () => {
    expect(
      buildModelSet({
        content: [],
        mode: 'normal',
        agentModel: 'auto:balance',
        thinkLevel: 0,
        isAutoMode: true,
      })?.usage_tier,
    ).toBeUndefined();
  });

  it.each([
    [{ isFreeMode: true }, 'free_mode'],
    [{ isEcoMode: true }, 'eco_mode'],
    [{ isAutoMode: true }, 'prime_mode'],
  ] as const)('preserves request tier independently of the shared auto model key: %j', (flags, tier) => {
    expect(
      buildModelSet(
        {
          content: [],
          mode: 'normal',
          agentModel: 'auto:lite',
          thinkLevel: 0,
          ...flags,
        },
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        { includeUsageTier: true },
      )?.usage_tier,
    ).toBe(tier);
  });

  it('does not assign a usage tier to a manually selected model', () => {
    expect(buildModelSet({
      content: [], mode: 'normal', agentModel: 'example-adaptive-model', thinkLevel: 0,
    })?.usage_tier).toBeUndefined();
  });
});

describe('telemetryUtils', () => {
  it('includes thinking telemetry fields in the simple telemetry ext', () => {
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'example-adaptive-model': {
          thinkingEnabled: false,
          effortLevel: 3,
          contextWindowTokens: 200000,
        },
      }),
    );

    expect(getSimpleTelemetryExt()).toEqual(
      expect.objectContaining({
        thinking: 0,
        fast: 0,
        context: '200K',
        effort_level: 'High',
      }),
    );
  });
});
