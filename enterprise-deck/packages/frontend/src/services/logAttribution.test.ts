import { describe, expect, it } from 'vitest';
import { getLogAttributionConfig } from './logAttribution';

describe('getLogAttributionConfig', () => {
  it.each([
    ['cloud.verdent.ai', 'prod'],
    ['verdent.ai', 'prod'],
    ['www.verdent.ai', 'prod'],
    ['fenji-cloud.verdent.ai', 'fenji'],
    ['docs.fenji.verdent.ai', 'fenji'],
    ['test-cloud.verdent.ai', 'test'],
    ['local.verdent.ai', 'local'],
    ['localhost', 'local'],
    ['127.0.0.1', 'local'],
    ['dev-cloud.verdent.ai', 'test'],
    ['nofenji.internal.example.com', 'dev'],
    ['preview.example.com', 'dev'],
  ])('maps %s to %s', (hostname, scope) => {
    expect(getLogAttributionConfig(hostname).scope).toBe(scope);
  });
});
