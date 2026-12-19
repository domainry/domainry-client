import { describe, expect, it } from 'vitest';
import type { AgentModel } from '@verdent/main/types';
import {
  getLegacyReasoningBadgeLabel,
  getModelCapabilityBadgeLabel,
  hasContextWindowCapability,
  hasEffortCapability,
  hasFastModeCapability,
  isModelCapabilityEditable,
  resolveModelCapabilitySelection,
  resolveModelRequestOptions,
  shouldShowThinkingToggle,
  withDefaultContextWindowSelection,
} from './modelCapabilityOptions';

const MODEL: AgentModel = {
  key: 'example-capability-model',
  label: 'Example Capability Model',
  icon: 'openai',
  costMultiplier: 1,
  tagline: '',
  creditsDescription: '',
  effortLevels: [
    { level: 1, label: 'low' },
    { level: 2, label: 'medium' },
    { level: 3, label: 'high' },
  ],
  defaultEffortLevel: 3,
  supportsFastMode: true,
  contextWindow: '200K',
  contextWindows: [
    { display: '200K', tokens: 200000 },
    { display: '1M', tokens: 1000000 },
  ],
};

const ADAPTIVE_MODEL: AgentModel = {
  ...MODEL,
  key: 'example-adaptive-model',
  label: 'Example Adaptive Model',
  supportsAdaptiveThinking: true,
};

const DEFAULT_OFF_ADAPTIVE_MODEL: AgentModel = {
  ...ADAPTIVE_MODEL,
  key: 'example-default-off-adaptive-model',
  defaultThinkingEnabled: false,
};

describe('modelCapabilityOptions', () => {
  it('detects editable models from capability fields', () => {
    expect(isModelCapabilityEditable(MODEL)).toBe(true);
    expect(hasEffortCapability(MODEL)).toBe(true);
    expect(hasFastModeCapability(MODEL)).toBe(true);
    expect(hasContextWindowCapability(MODEL)).toBe(true);
    expect(shouldShowThinkingToggle(MODEL)).toBe(false);
    expect(shouldShowThinkingToggle(ADAPTIVE_MODEL)).toBe(true);
    expect(
      isModelCapabilityEditable({
        key: 'future-model',
        label: 'Future Model',
        icon: 'openai',
        costMultiplier: 1,
        tagline: '',
        creditsDescription: '',
        effortLevels: [{ level: 1, label: 'low' }],
      }),
    ).toBe(true);
    expect(
      isModelCapabilityEditable({
        key: 'basic',
        label: 'Basic',
        icon: 'openai',
        costMultiplier: 1,
        tagline: '',
        creditsDescription: '',
      }),
    ).toBe(false);
  });

  it('resolves stored values when they are valid', () => {
    expect(
      resolveModelCapabilitySelection(MODEL, {
        thinkingEnabled: true,
        effortLevel: 1,
        fastModeEnabled: true,
        contextWindowTokens: 1000000,
      }),
    ).toEqual({
      thinkingEnabled: true,
      effortLevel: 1,
      fastModeEnabled: true,
      contextWindowTokens: 1000000,
    });
  });

  it('falls back to model defaults when stored values are invalid', () => {
    expect(
      resolveModelCapabilitySelection(MODEL, {
        effortLevel: 999,
        contextWindowTokens: 999,
      }),
    ).toEqual({
      thinkingEnabled: true,
      effortLevel: 3,
      fastModeEnabled: false,
      contextWindowTokens: 200000,
    });
  });

  it('derives request fields from an explicit capability selection', () => {
    expect(
      resolveModelRequestOptions(MODEL, {
        thinkingEnabled: true,
        effortLevel: 2,
        fastModeEnabled: true,
        contextWindowTokens: 1000000,
      }),
    ).toEqual({
      selectedEffortLabel: 'medium',
      fastModeEnabled: true,
      selectedContextWindowTokens: 1000000,
      thinkingEnabled: true,
    });
  });

  it('derives default effort when thinking toggle defaults to on', () => {
    expect(resolveModelRequestOptions(MODEL, {})).toEqual({
      selectedEffortLabel: 'high',
      thinkingEnabled: true,
    });
  });

  it('uses the provider thinking default when no user preference is stored', () => {
    expect(resolveModelRequestOptions(DEFAULT_OFF_ADAPTIVE_MODEL, {})).toEqual({
      selectedEffortLabel: 'high',
      thinkingEnabled: false,
    });
  });

  it('returns effort even when thinking toggle is off (independent dimensions)', () => {
    expect(resolveModelRequestOptions(ADAPTIVE_MODEL, { thinkingEnabled: false })).toEqual({
      selectedEffortLabel: 'high',
      thinkingEnabled: false,
    });
  });

  it('does not infer a context request field when no context selection is stored', () => {
    expect(resolveModelRequestOptions(ADAPTIVE_MODEL, { thinkingEnabled: false })).not.toHaveProperty(
      'selectedContextWindowTokens',
    );
  });

  it('can persist the UI default context as an explicit selection', () => {
    expect(withDefaultContextWindowSelection(MODEL, { effortLevel: 2 })).toEqual({
      effortLevel: 2,
      contextWindowTokens: 200000,
    });
  });

  it('formats badge labels from explicit model capability selections', () => {
    // Nothing active → no label
    expect(getModelCapabilityBadgeLabel(undefined)).toBeUndefined();
    expect(getModelCapabilityBadgeLabel({})).toBeUndefined();

    // Thinking off → "No Thinking"
    expect(getModelCapabilityBadgeLabel({ thinkingEnabled: false })).toBe('No Thinking');

    // Thinking on without a graded effort → generic "Thinking"
    expect(getModelCapabilityBadgeLabel({ thinkingEnabled: true })).toBe('Thinking');

    // Effort → "{Effort}" when thinking on, "{Effort} No Thinking" when off
    expect(getModelCapabilityBadgeLabel({ selectedEffortLabel: 'low' })).toBe('Low');
    expect(getModelCapabilityBadgeLabel({ selectedEffortLabel: 'medium' })).toBe('Medium');
    expect(getModelCapabilityBadgeLabel({ selectedEffortLabel: 'high' })).toBe('High');
    expect(getModelCapabilityBadgeLabel({ selectedEffortLabel: 'max' })).toBe('Max');
    expect(
      getModelCapabilityBadgeLabel({
        selectedEffortLabel: 'high',
        thinkingEnabled: false,
      }),
    ).toBe('High No Thinking');

    // Fast → "Fast"
    expect(getModelCapabilityBadgeLabel({ fastModeEnabled: true })).toBe('Fast');

    // Fast + effort → "{Effort} Fast"
    expect(
      getModelCapabilityBadgeLabel({
        selectedEffortLabel: 'extra high',
        fastModeEnabled: true,
      }),
    ).toBe('Extra High Fast');

    // Fast + thinking off → "Fast No Thinking"
    expect(
      getModelCapabilityBadgeLabel({ fastModeEnabled: true, thinkingEnabled: false }),
    ).toBe('Fast No Thinking');
    expect(
      getModelCapabilityBadgeLabel({
        selectedEffortLabel: 'high',
        fastModeEnabled: true,
        thinkingEnabled: false,
      }),
    ).toBe('High Fast No Thinking');

    // 1M context → "1M" prefix
    expect(getModelCapabilityBadgeLabel({ selectedContextWindowTokens: 1_000_000 })).toBe('1M');
    expect(
      getModelCapabilityBadgeLabel({
        selectedContextWindowTokens: 1_000_000,
        selectedEffortLabel: 'high',
      }),
    ).toBe('1M High');
    expect(
      getModelCapabilityBadgeLabel({
        selectedContextWindowTokens: 200_000,
        selectedEffortLabel: 'high',
      }),
    ).toBe('High');
  });

  it('normalizes legacy reasoning-level selections into the badge vocabulary', () => {
    // level 0 → "No Thinking"
    expect(getLegacyReasoningBadgeLabel([{ level: 0, label: 'Off' }], 0)).toBe('No Thinking');

    // single graded level (pure on/off) → generic "Thinking"
    expect(
      getLegacyReasoningBadgeLabel(
        [
          { level: 0, label: 'Thinking Off' },
          { level: 1, label: 'Thinking On' },
        ],
        1,
      ),
    ).toBe('Thinking');

    // multiple graded levels → the selected level's title-cased label
    const levels = [
      { level: 0, label: 'None' },
      { level: 1, label: 'low' },
      { level: 2, label: 'medium' },
      { level: 3, label: 'high' },
    ];
    expect(getLegacyReasoningBadgeLabel(levels, 0)).toBe('No Thinking');
    expect(getLegacyReasoningBadgeLabel(levels, 1)).toBe('Low');
    expect(getLegacyReasoningBadgeLabel(levels, 3)).toBe('High');

    // a temporarily unavailable selected level → generic "Thinking"
    expect(getLegacyReasoningBadgeLabel(levels, 4)).toBe('Thinking');
  });

  it('treats capability models as field-driven without key-specific mutation', () => {
    expect(
      resolveModelRequestOptions(
        {
          key: 'future-fast-model',
          label: 'Future Fast Model',
          icon: 'openai',
          costMultiplier: 1,
          tagline: '',
          creditsDescription: '',
          effortLevels: [
            { level: 1, label: 'low' },
            { level: 2, label: 'medium' },
            { level: 3, label: 'high' },
          ],
          supportsFastMode: true,
          contextWindows: [
            { display: '200K', tokens: 200000 },
            { display: '1M', tokens: 1000000 },
          ],
        },
        {
          effortLevel: 3,
          fastModeEnabled: true,
          contextWindowTokens: 1000000,
        },
      ),
    ).toEqual({
      selectedEffortLabel: 'high',
      fastModeEnabled: true,
      selectedContextWindowTokens: 1000000,
      thinkingEnabled: true,
    });
  });

  it('does not expose capability options for models without documented fields', () => {
    const legacyModel: AgentModel = {
      key: 'legacy-model',
      label: 'Legacy Model',
      icon: 'openai',
      costMultiplier: 1,
      tagline: '',
      creditsDescription: '',
      reasoningLevels: [
        { level: 1, label: 'Low' },
        { level: 2, label: 'Medium' },
      ],
    };

    expect(isModelCapabilityEditable(legacyModel)).toBe(false);
    expect(resolveModelCapabilitySelection(legacyModel, { thinkingEnabled: true })).toEqual({});
    expect(resolveModelRequestOptions(legacyModel, { thinkingEnabled: true })).toEqual({});
  });
});
