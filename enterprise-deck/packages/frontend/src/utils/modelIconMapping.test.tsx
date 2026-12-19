import { describe, expect, it } from 'vitest';
import { BalanceIcon } from '@verdent/design/icons';
import { getModelIcon, getModelIconByModelId, inferIconFromModelId } from './modelIconMapping';

describe('inferIconFromModelId', () => {
  it('infers deepseek and qwen icons from model ids', () => {
    expect(inferIconFromModelId('deepseek-chat')).toBe('deepseek');
    expect(inferIconFromModelId('DeepSeek-R2')).toBe('deepseek');
    expect(inferIconFromModelId('qwen3.6-max')).toBe('qwen');
    expect(inferIconFromModelId('Qwen/Qwen3-Coder')).toBe('qwen');
  });

  it('keeps existing inference rules and fallback', () => {
    expect(inferIconFromModelId('claude-opus-4-6')).toBe('claude');
    expect(inferIconFromModelId('gpt-5.4')).toBe('openai');
    expect(inferIconFromModelId('some-unknown-model')).toBe('default');
    expect(getModelIcon('default')).toBe(BalanceIcon);
    expect(getModelIconByModelId('some-unknown-model')).toBe(BalanceIcon);
    expect(getModelIconByModelId('some-unknown-model', 'openai')).toBe(getModelIcon('openai'));
  });
});
