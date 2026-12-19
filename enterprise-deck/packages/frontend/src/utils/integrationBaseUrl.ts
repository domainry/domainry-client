import {
  resolveVerdentIntegrationBaseUrl,
  type VerdentServiceStage,
} from '@verdent/shared/config/verdentServiceConfig';

export type IntegrationStage = VerdentServiceStage;

const INTEGRATION_PROXY_PREFIX = '/integrationorigin';

function resolveFrontendIntegrationBaseUrl(stage?: IntegrationStage): string {
  return resolveVerdentIntegrationBaseUrl(stage ?? 'dev');
}

function isCanonicalIntegrationBaseUrl(value: string): boolean {
  return (['prod', 'fenji', 'dev'] as const).some(
    stage => value === resolveVerdentIntegrationBaseUrl(stage),
  );
}

export function resolveIntegrationBaseUrl(
  stage?: IntegrationStage,
  explicitUrl?: string | null,
): string {
  const override = explicitUrl?.trim();
  if (override) {
    // 支持相对路径 proxy 前缀（如 /integrationorigin）和绝对 URL
    if (override.startsWith('/')) {
      return override.replace(/\/+$/, '');
    }
    if (/^https?:\/\//i.test(override)) {
      const normalizedOverride = override.replace(/\/+$/, '');
      // Build-time canonical URLs must not pin a bundle to a different stage.
      // Custom/local origins remain authoritative explicit overrides.
      if (stage && isCanonicalIntegrationBaseUrl(normalizedOverride)) {
        return resolveFrontendIntegrationBaseUrl(stage);
      }
      return normalizedOverride;
    }
  }

  return resolveFrontendIntegrationBaseUrl(stage);
}

export function resolveIntegrationPublicBaseUrl(
  stage?: IntegrationStage,
  explicitUrl?: string | null,
): string {
  const baseUrl = resolveIntegrationBaseUrl(stage, explicitUrl);
  const fallbackUrl = resolveFrontendIntegrationBaseUrl(stage);

  if (baseUrl === INTEGRATION_PROXY_PREFIX || baseUrl.startsWith(`${INTEGRATION_PROXY_PREFIX}/`)) {
    return fallbackUrl;
  }

  try {
    const url = new URL(baseUrl);
    const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const hasProxyPrefix =
      url.pathname === INTEGRATION_PROXY_PREFIX ||
      url.pathname.startsWith(`${INTEGRATION_PROXY_PREFIX}/`);

    if (isLocalhost) {
      return fallbackUrl;
    }

    if (hasProxyPrefix) {
      url.pathname = '';
      url.search = '';
      url.hash = '';
      if (url.hostname.endsWith('verdent.ai')) {
        url.protocol = 'https:';
      }
      return url.toString().replace(/\/+$/, '');
    }
  } catch {
    return fallbackUrl;
  }

  return baseUrl;
}
