import { describe, expect, it } from 'vitest';
import { __testables__ } from '../tsAgentInputConversion.js';

const { numberOrUndefined, buildUserTurnMetadata } = __testables__;

describe('numberOrUndefined', () => {
  it('returns undefined for null', () => {
    // ProseMirror node attrs serialize missing fields as `null`, which used
    // to leak into ts-agent's resolveFileMention range branch and produce
    // labels like `chat-normal.sh:null-null`. Coercion must stop that.
    expect(numberOrUndefined(null)).toBeUndefined();
  });

  it('returns undefined for non-number values', () => {
    expect(numberOrUndefined(undefined)).toBeUndefined();
    expect(numberOrUndefined('10')).toBeUndefined();
    expect(numberOrUndefined(Number.NaN)).toBeUndefined();
    expect(numberOrUndefined(Number.POSITIVE_INFINITY)).toBeUndefined();
  });

  it('preserves real numeric values', () => {
    expect(numberOrUndefined(0)).toBe(0);
    expect(numberOrUndefined(10)).toBe(10);
    expect(numberOrUndefined(-5)).toBe(-5);
  });
});

describe('buildUserTurnMetadata', () => {
  it('maps model request option fields into transcript metadata', () => {
    const metadata = buildUserTurnMetadata({
      rawText: 'hello',
      content: [],
      mode: 'normal',
      thinkLevel: 2,
      effort: 'medium',
      speed: 'fast',
      context_window_tokens: 200000,
    });

    expect(metadata).toMatchObject({
      mode: 'normal',
      thinkLevel: 2,
      effort: 'medium',
      speed: 'fast',
      contextWindowTokens: 200000,
    });
  });
});
