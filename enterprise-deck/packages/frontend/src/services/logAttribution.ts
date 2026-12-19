export type LogAttributionScope = 'prod' | 'fenji' | 'test' | 'dev' | 'local';

export interface LogAttributionConfig {
  scope: LogAttributionScope;
}

export function getLogAttributionConfig(hostname: string): LogAttributionConfig {
  const normalized = hostname.toLowerCase().split(':')[0];

  if (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === 'local.verdent.ai'
  ) {
    return { scope: 'local' };
  }
  if (normalized === 'fenji-cloud.verdent.ai' || normalized.endsWith('.fenji.verdent.ai')) {
    return { scope: 'fenji' };
  }
  // dev Cloud authenticates through test.verdent.ai, so its cross-domain attribution must share the test scope.
  if (
    normalized === 'test.verdent.ai' ||
    normalized === 'www.test.verdent.ai' ||
    normalized === 'test-cloud.verdent.ai' ||
    normalized === 'dev-cloud.verdent.ai'
  ) {
    return { scope: 'test' };
  }
  if (normalized === 'verdent.ai' || normalized === 'www.verdent.ai' || normalized === 'cloud.verdent.ai') {
    return { scope: 'prod' };
  }
  return { scope: 'dev' };
}

export function getCurrentLogAttributionConfig(): LogAttributionConfig {
  return getLogAttributionConfig(typeof window === 'undefined' ? '' : window.location.hostname);
}
