import { describe, expect, it } from 'vitest';

import {
  normalizeVerdentServiceBaseUrl,
  parseVerdentServiceStage,
  resolveVerdentIntegrationBaseUrl,
  resolveVerdentServiceBaseUrl,
} from './verdentServiceConfig.js';

describe('verdentServiceConfig', () => {
  it('maps every supported stage to the canonical service origin', () => {
    expect(resolveVerdentServiceBaseUrl('memory', 'prod')).toBe(
      'https://memory.verdent.ai',
    );
    expect(resolveVerdentServiceBaseUrl('agent', 'fenji')).toBe(
      'https://fenji-agent.verdent.ai',
    );
    expect(resolveVerdentServiceBaseUrl('llm-proxy', 'dev')).toBe(
      'https://dev-llm-proxy.verdent.ai',
    );
    expect(resolveVerdentIntegrationBaseUrl('prod')).toBe(
      'https://integration.verdent.ai',
    );
    expect(resolveVerdentIntegrationBaseUrl('fenji')).toBe(
      'https://fenji-integration.verdent.ai',
    );
    expect(resolveVerdentIntegrationBaseUrl('dev')).toBe(
      'https://dev-integration.verdent.ai',
    );
  });

  it('parses supported stage values without inventing a fallback', () => {
    expect(parseVerdentServiceStage(' FENJI ')).toBe('fenji');
    expect(parseVerdentServiceStage('dev')).toBe('dev');
    expect(parseVerdentServiceStage('online')).toBeUndefined();
    expect(parseVerdentServiceStage(undefined)).toBeUndefined();
  });

  it('normalizes trailing slashes without changing a configured path', () => {
    expect(normalizeVerdentServiceBaseUrl(' https://integration.test/base/// ')).toBe(
      'https://integration.test/base',
    );
  });
});
