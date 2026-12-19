import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/models/AppController', () => ({
  appController: {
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

import {
  getThinkModeFieldsFromCapability,
  getThinkModeFieldsFromMessage,
} from './thinkModeTelemetry';

describe('thinkModeTelemetry', () => {
  it('treats explicit thinking off as thinking: 0 even when effort exists on the message', () => {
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

    expect(
      getThinkModeFieldsFromMessage({
        content: [],
        mode: 'normal',
        agentModel: 'example-adaptive-model',
        planModel: 'example-adaptive-model',
        thinkLevel: 0,
        effort: 'high',
        context_window_tokens: 200000,
      } as never),
    ).toEqual({
      thinking: 0,
      fast: 0,
      context: '200K',
      effort_level: 'High',
    });
  });

  it('keeps explicit capability-off semantics when formatting capability options', () => {
    expect(
      getThinkModeFieldsFromCapability({
        thinkingEnabled: false,
        selectedEffortLabel: 'high',
        selectedContextWindowTokens: 1000000,
        fastModeEnabled: true,
      }),
    ).toEqual({
      thinking: 0,
      fast: 1,
      context: '1M',
      effort_level: 'High',
    });
  });
});
