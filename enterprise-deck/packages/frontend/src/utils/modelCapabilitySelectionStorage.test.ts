import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  loadModelCapabilitySelection,
  saveModelCapabilitySelection,
  subscribeModelCapabilitySelection,
} from './modelCapabilitySelectionStorage';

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

describe('modelCapabilitySelectionStorage', () => {
  it('returns an empty selection when nothing is stored', () => {
    expect(loadModelCapabilitySelection('gpt-5')).toEqual({});
  });

  it('persists per-model selections', () => {
    saveModelCapabilitySelection('gpt-5', {
      thinkingEnabled: true,
      effortLevel: 2,
      fastModeEnabled: true,
      contextWindowTokens: 200000,
    });

    expect(loadModelCapabilitySelection('gpt-5')).toEqual({
      thinkingEnabled: true,
      effortLevel: 2,
      fastModeEnabled: true,
      contextWindowTokens: 200000,
    });
    expect(loadModelCapabilitySelection('claude-opus-4-8')).toEqual({});
  });

  it('merges partial updates with the latest stored selection', () => {
    saveModelCapabilitySelection('claude-opus-4-8', {
      contextWindowTokens: 1000000,
    });
    saveModelCapabilitySelection('claude-opus-4-8', {
      thinkingEnabled: true,
      effortLevel: 1,
    });

    expect(loadModelCapabilitySelection('claude-opus-4-8')).toEqual({
      contextWindowTokens: 1000000,
      thinkingEnabled: true,
      effortLevel: 1,
    });
  });

  it('sanitizes invalid stored values', () => {
    localStorage.setItem(
      'verdent:model-capability-selection',
      JSON.stringify({
        'gpt-5': {
          thinkingEnabled: 'true',
          effortLevel: '2',
          fastModeEnabled: 'true',
          contextWindowTokens: 200000,
        },
      }),
    );

    expect(loadModelCapabilitySelection('gpt-5')).toEqual({
      contextWindowTokens: 200000,
    });
  });

  it('notifies listeners after saving selections', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeModelCapabilitySelection(listener);

    saveModelCapabilitySelection('gpt-5', {
      thinkingEnabled: true,
    });

    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
