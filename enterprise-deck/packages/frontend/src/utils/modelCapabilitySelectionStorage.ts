import { safeGetStorage, safeSetStorage } from './storage';

export interface StoredModelCapabilitySelection {
  thinkingEnabled?: boolean;
  effortLevel?: number;
  fastModeEnabled?: boolean;
  contextWindowTokens?: number;
}

const STORAGE_KEY = 'verdent:model-capability-selection';
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach(listener => listener());
}

function sanitizeSelection(value: unknown): StoredModelCapabilitySelection {
  if (!value || typeof value !== 'object') {
    return {};
  }

  const record = value as Record<string, unknown>;
  const selection: StoredModelCapabilitySelection = {};

  if (typeof record.thinkingEnabled === 'boolean') {
    selection.thinkingEnabled = record.thinkingEnabled;
  }

  if (typeof record.effortLevel === 'number' && Number.isFinite(record.effortLevel)) {
    selection.effortLevel = record.effortLevel;
  }

  if (typeof record.fastModeEnabled === 'boolean') {
    selection.fastModeEnabled = record.fastModeEnabled;
  }

  if (
    typeof record.contextWindowTokens === 'number' &&
    Number.isFinite(record.contextWindowTokens)
  ) {
    selection.contextWindowTokens = record.contextWindowTokens;
  }

  return selection;
}

function sanitizeSelectionMap(
  value: unknown,
): Record<string, StoredModelCapabilitySelection> {
  if (!value || typeof value !== 'object') {
    return {};
  }

  const map: Record<string, StoredModelCapabilitySelection> = {};

  for (const [modelKey, selection] of Object.entries(value as Record<string, unknown>)) {
    if (typeof modelKey !== 'string' || modelKey.length === 0) {
      continue;
    }
    map[modelKey] = sanitizeSelection(selection);
  }

  return map;
}

export function loadModelCapabilitySelection(modelKey: string): StoredModelCapabilitySelection {
  const stored = safeGetStorage<unknown>(STORAGE_KEY, null);
  const selectionMap = sanitizeSelectionMap(stored);
  return selectionMap[modelKey] ?? {};
}

export function saveModelCapabilitySelection(
  modelKey: string,
  selection: StoredModelCapabilitySelection,
): void {
  const stored = safeGetStorage<unknown>(STORAGE_KEY, null);
  const selectionMap = sanitizeSelectionMap(stored);
  selectionMap[modelKey] = {
    ...(selectionMap[modelKey] ?? {}),
    ...sanitizeSelection(selection),
  };
  safeSetStorage(STORAGE_KEY, selectionMap);
  notifyListeners();
}

export function subscribeModelCapabilitySelection(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
