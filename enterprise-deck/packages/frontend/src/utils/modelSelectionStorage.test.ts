import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AgentModel } from '@verdent/main/types';

import type { ModelPreset } from '../constants/modelPreset';
import {
  clearStoredManualModelSelection,
  loadModelSelection,
  type PresetSelectionData,
  saveModelSelection,
  type SingleSelectionData,
} from './modelSelectionStorage';

const STORAGE_KEY = 'verdent:last-selected-model';
const SIGNATURE_KEY = 'verdent:model-catalog-default-signature';
const USER_CONFIGURED_SELECTION_KEY = 'verdent:model-selection-user-configured';

// jsdom in this project does not always expose a working `localStorage`
// global, so we install a deterministic in-memory shim before each test.
function installMemoryStorage(): Map<string, string> {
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
  return store;
}

// Manually pre-seed the catalog signature so subsequent loadModelSelection
// calls do NOT trigger the "catalog changed" reset path. We mirror the
// computeCatalogDefaultSignature implementation here to keep the test
// independent from internal helpers.
function primeSignature(
  storage: Map<string, string>,
  allModels: AgentModel[],
  allPresets: ModelPreset[] = [],
): void {
  const modelEntries = allModels
    .map(m => {
      const levelKeys = (m.reasoningLevels ?? []).map(l => l.level).sort((a, b) => a - b);
      return [m.key, m.defaultReasoningLevel ?? null, levelKeys] as const;
    })
    .sort(([a], [b]) => a.localeCompare(b));
  const presetEntries = allPresets
    .filter(p => p.type === 'system')
    .map(p => {
      const levelKeys = (p.reasoningLevels ?? []).map(l => l.level).sort((a, b) => a - b);
      return [p.id, p.defaultReasoningLevel ?? null, levelKeys] as const;
    })
    .sort(([a], [b]) => a.localeCompare(b));
  storage.set(
    SIGNATURE_KEY,
    JSON.stringify(JSON.stringify({ models: modelEntries, presets: presetEntries })),
  );
}

function makeModel(overrides: Partial<AgentModel> & { key: string }): AgentModel {
  return {
    label: overrides.key,
    icon: 'default',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    enabled: true,
    reasoningLevels: [
      { level: 1, label: 'Off' },
      { level: 2, label: 'Low' },
      { level: 3, label: 'Medium' },
      { level: 4, label: 'High' },
    ],
    ...overrides,
  };
}

describe('loadModelSelection - catalog default signature reset', () => {
  let storage: Map<string, string>;
  beforeEach(() => {
    storage = installMemoryStorage();
  });

  it('migrates removed preset selections to the Prime routing policy', () => {
    saveModelSelection({ type: 'preset', id: 'performance', thinkLevel: 3, planThinkLevel: 3 });

    const result = loadModelSelection({ allModels: [makeModel({ key: 'm1' })], allPresets: [] });

    expect(result).toEqual({ type: 'single', id: 'auto:performance', thinkLevel: 0 });
  });

  it('keeps stored thinkLevel when catalog signature is unchanged (single selection)', () => {
    const model = makeModel({ key: 'm1', defaultReasoningLevel: 3 });
    const stored: SingleSelectionData = { type: 'single', id: 'm1', thinkLevel: 2 };
    saveModelSelection(stored);
    primeSignature(storage, [model]);
    // With a matching signature pre-seeded, loadModelSelection must NOT
    // touch the persisted thinkLevel even though it differs from the
    // model's defaultReasoningLevel.
    const result = loadModelSelection({ allModels: [model], allPresets: [] });
    expect(result).toEqual({ type: 'single', id: 'm1', thinkLevel: 2 });
  });

  it('falls back to an unrestricted preset when the stored preset contains a restricted model', () => {
    const restricted = makeModel({ key: 'restricted' });
    const available = makeModel({ key: 'available' });
    const performance: ModelPreset = {
      id: 'performance',
      name: 'Performance',
      type: 'system',
      agentModel: 'restricted',
      planModel: 'restricted,available',
      description: '',
    };
    const balance: ModelPreset = {
      id: 'balance',
      name: 'Balance',
      type: 'system',
      agentModel: 'available',
      planModel: 'available',
      description: '',
    };
    saveModelSelection({ type: 'preset', id: 'performance', thinkLevel: 2, planThinkLevel: 2 });

    const result = loadModelSelection({
      allModels: [restricted, available],
      allPresets: [performance, balance],
      defaultPresetId: 'performance',
      restrictedModelKeys: ['restricted'],
    } as never);

    expect(result).toEqual({ type: 'preset', id: 'balance', thinkLevel: 0, planThinkLevel: 0 });
  });

  it('does not choose an unavailable BYOK model as the unrestricted fallback', () => {
    const restricted = makeModel({ key: 'restricted' });
    const byok = makeModel({ key: 'byok', isCustom: true });
    const available = makeModel({ key: 'available' });
    saveModelSelection({ type: 'single', id: 'restricted', thinkLevel: 0 });

    const result = loadModelSelection({
      allModels: [restricted, byok, available],
      allPresets: [],
      restrictedModelKeys: ['restricted'],
      isFallbackModelAvailable: model => !model.isCustom,
    } as never);

    expect(result).toEqual({ type: 'single', id: 'available', thinkLevel: 1 });
  });

  it('resets stored thinkLevel to new default when catalog defaultReasoningLevel changes (single)', () => {
    const oldModel = makeModel({ key: 'm1', defaultReasoningLevel: 2 });
    saveModelSelection({ type: 'single', id: 'm1', thinkLevel: 2 });
    primeSignature(storage, [oldModel]);

    // Remote pushes new defaultReasoningLevel.
    const newModel = makeModel({ key: 'm1', defaultReasoningLevel: 3 });
    const result = loadModelSelection({ allModels: [newModel], allPresets: [] });
    expect(result).toEqual({ type: 'single', id: 'm1', thinkLevel: 3 });

    // Stored value should also be persisted to the new default so subsequent
    // loads stay consistent.
    const persisted = JSON.parse(storage.get(STORAGE_KEY) ?? 'null');
    expect(persisted).toEqual({ type: 'single', id: 'm1', thinkLevel: 3 });
    expect(storage.get(SIGNATURE_KEY)).toBeDefined();
  });

  it('falls back to reasoningLevels[0] when remote has no defaultReasoningLevel (single)', () => {
    const oldModel = makeModel({ key: 'm1', defaultReasoningLevel: 3 });
    saveModelSelection({ type: 'single', id: 'm1', thinkLevel: 3 });
    primeSignature(storage, [oldModel]);

    const newModel = makeModel({ key: 'm1', defaultReasoningLevel: undefined });
    const result = loadModelSelection({ allModels: [newModel], allPresets: [] });
    expect(result).toEqual({ type: 'single', id: 'm1', thinkLevel: 1 });
  });

  it('resets stored thinkLevel when model reasoningLevels change without defaultReasoningLevel', () => {
    const oldModel = makeModel({
      key: 'MiniMax-M2.7',
      defaultReasoningLevel: undefined,
      reasoningLevels: [{ level: 4, label: 'Think On' }],
    });
    saveModelSelection({ type: 'single', id: 'MiniMax-M2.7', thinkLevel: 4 });
    primeSignature(storage, [oldModel]);

    const newModel = makeModel({
      key: 'MiniMax-M2.7',
      defaultReasoningLevel: undefined,
      reasoningLevels: [
        { level: 0, label: 'Think Off' },
        { level: 4, label: 'Think On' },
      ],
    });
    const result = loadModelSelection({ allModels: [newModel], allPresets: [] });
    expect(result).toEqual({ type: 'single', id: 'MiniMax-M2.7', thinkLevel: 0 });
  });

  it('resets both thinkLevel and planThinkLevel for preset selection when catalog changes', () => {
    const agent = makeModel({ key: 'agent', defaultReasoningLevel: 2 });
    const planner = makeModel({ key: 'planner', defaultReasoningLevel: 2 });
    const preset: ModelPreset = {
      id: 'balance',
      name: 'Balance',
      type: 'system',
      agentModel: 'agent',
      planModel: 'planner',
      description: '',
    };

    const stored: PresetSelectionData = {
      type: 'preset',
      id: 'balance',
      thinkLevel: 2,
      planThinkLevel: 2,
    };
    saveModelSelection(stored);
    primeSignature(storage, [agent, planner]);

    const newAgent = makeModel({ key: 'agent', defaultReasoningLevel: 3 });
    const newPlanner = makeModel({ key: 'planner', defaultReasoningLevel: 4 });
    const result = loadModelSelection({
      allModels: [newAgent, newPlanner],
      allPresets: [preset],
    });
    expect(result).toEqual({
      type: 'preset',
      id: 'balance',
      thinkLevel: 3,
      planThinkLevel: 4,
    });
  });

  it('does not touch preset thinkLevel when catalog signature is unchanged', () => {
    const agent = makeModel({ key: 'agent', defaultReasoningLevel: 3 });
    const planner = makeModel({ key: 'planner', defaultReasoningLevel: 3 });
    const preset: ModelPreset = {
      id: 'balance',
      name: 'Balance',
      type: 'system',
      agentModel: 'agent',
      planModel: 'planner',
      description: '',
    };

    saveModelSelection({
      type: 'preset',
      id: 'balance',
      thinkLevel: 2,
      planThinkLevel: 2,
    });
    primeSignature(storage, [agent, planner], [preset]);

    const result = loadModelSelection({
      allModels: [agent, planner],
      allPresets: [preset],
    });
    expect(result).toEqual({
      type: 'preset',
      id: 'balance',
      thinkLevel: 2,
      planThinkLevel: 2,
    });
  });

  it('primes signature on first run without forcing reset on already-default selection', () => {
    const model = makeModel({ key: 'm1', defaultReasoningLevel: 3 });
    saveModelSelection({ type: 'single', id: 'm1', thinkLevel: 3 });
    // No previously persisted signature: signature mismatch is treated as
    // "changed", so the loader will compute the new default, which equals 3.
    const result = loadModelSelection({ allModels: [model], allPresets: [] });
    expect(result).toEqual({ type: 'single', id: 'm1', thinkLevel: 3 });
    expect(storage.get(SIGNATURE_KEY)).toBeDefined();
  });

  it('preserves stored team byok selections when the key is provided by team api config', () => {
    saveModelSelection({ type: 'single', id: 'team:team-1:gpt-4o', thinkLevel: 0 });

    const result = loadModelSelection({
      allModels: [],
      allPresets: [],
      additionalValidSingleModelKeys: ['team:team-1:gpt-4o'],
    });

    expect(result).toEqual({ type: 'single', id: 'team:team-1:gpt-4o', thinkLevel: 0 });
  });
});

describe('clearStoredManualModelSelection', () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    storage = installMemoryStorage();
  });

  it('removes the disabled model preference so the subscription default can apply', () => {
    saveModelSelection({ type: 'single', id: 'gpt-5.6-sol', thinkLevel: 2 });

    expect(clearStoredManualModelSelection('gpt-5.6-sol')).toBe(true);
    expect(storage.get(STORAGE_KEY)).toBeUndefined();
    expect(storage.get(USER_CONFIGURED_SELECTION_KEY)).toBeUndefined();
  });
});
