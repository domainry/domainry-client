export type VerdentServiceStage = 'prod' | 'fenji' | 'dev';

export function parseVerdentServiceStage(
  value: string | undefined,
): VerdentServiceStage | undefined {
  const normalized = value?.trim().toLowerCase();
  if (normalized === 'prod' || normalized === 'fenji' || normalized === 'dev') {
    return normalized;
  }
  return undefined;
}

/** Resolve a Verdent product service origin for a deployment stage. */
export function resolveVerdentServiceBaseUrl(
  service: string,
  stage: VerdentServiceStage = 'prod',
): string {
  const prefix = stage === 'prod' ? '' : `${stage}-`;
  return `https://${prefix}${service}.verdent.ai`;
}

export function normalizeVerdentServiceBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/g, '');
}

export function resolveVerdentIntegrationBaseUrl(
  stage: VerdentServiceStage = 'prod',
): string {
  return resolveVerdentServiceBaseUrl('integration', stage);
}
