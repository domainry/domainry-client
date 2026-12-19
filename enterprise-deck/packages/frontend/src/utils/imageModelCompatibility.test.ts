import type { AgentModel } from '@verdent/main/types';
import { describe, expect, it } from 'vitest';
import { findByokTextOnlyTargetModel } from './imageModelCompatibility';

const models = [
  { key: 'vision-model', supportsImages: true },
  { key: 'byok:text-only', supportsImages: false },
  { key: 'byok:vision', supportsImages: true },
] as AgentModel[];

describe('findByokTextOnlyTargetModel', () => {
  it('finds a text-only BYOK model in the actual multi-model targets', () => {
    expect(
      findByokTextOnlyTargetModel({
        agentModel: 'vision-model',
        selectedMultiModels: ['vision-model', 'byok:text-only'],
        multiModelEnabled: true,
        models,
      }),
    ).toBe('byok:text-only');
  });

  it('checks only the primary model outside multi-model sending', () => {
    expect(
      findByokTextOnlyTargetModel({
        agentModel: 'vision-model',
        selectedMultiModels: ['vision-model', 'byok:text-only'],
        multiModelEnabled: false,
        models,
      }),
    ).toBeUndefined();
  });

  it('allows a multi-model selection when every BYOK target supports images', () => {
    expect(
      findByokTextOnlyTargetModel({
        agentModel: 'vision-model',
        selectedMultiModels: ['vision-model', 'byok:vision'],
        multiModelEnabled: true,
        models,
      }),
    ).toBeUndefined();
  });
});
