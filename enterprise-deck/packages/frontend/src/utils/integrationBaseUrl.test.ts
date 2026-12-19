import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type RuntimeWindow = Window & {
  __VERDENT_RUNTIME__?: { integrationOrigin?: string };
};

const RUNTIME_PLACEHOLDER = '__INTEGRATION_ORIGIN__';
const DEV_URL = 'https://dev-integration.verdent.ai';
const PROD_URL = 'https://integration.verdent.ai';
const FENJI_URL = 'https://fenji-integration.verdent.ai';

async function loadFresh() {
  // Reset the module so the in-file imports re-evaluate against the current
  // window / import.meta.env state.
  vi.resetModules();
  vi.doMock('../services/orchestratorApiConfigEnv', () => ({ env: {} }));
  return import('./integrationBaseUrl');
}

describe('resolveIntegrationBaseUrl', () => {
  beforeEach(() => {
    delete (window as RuntimeWindow).__VERDENT_RUNTIME__;
  });

  afterEach(() => {
    delete (window as RuntimeWindow).__VERDENT_RUNTIME__;
    vi.doUnmock('../services/orchestratorApiConfigEnv');
  });

  describe('runtime-config takes priority', () => {
    it('uses __VERDENT_RUNTIME__.integrationOrigin even when stage is prod and override is fenji', async () => {
      // This is the exact production bug: a bundle baked with the fenji
      // VITE_DECK_INTEGRATION_URL got shipped to the prod CDN; runtime
      // config should win and serve the prod integration URL.
      (window as RuntimeWindow).__VERDENT_RUNTIME__ = {
        integrationOrigin: PROD_URL,
      };
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('prod', FENJI_URL)).toBe(PROD_URL);
    });

    it('strips a trailing slash on runtime origin', async () => {
      (window as RuntimeWindow).__VERDENT_RUNTIME__ = {
        integrationOrigin: `${PROD_URL}/`,
      };
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('prod')).toBe(PROD_URL);
    });

    it('treats the unfilled placeholder as absent and falls back', async () => {
      (window as RuntimeWindow).__VERDENT_RUNTIME__ = {
        integrationOrigin: RUNTIME_PLACEHOLDER,
      };
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('prod')).toBe(PROD_URL);
      expect(resolveIntegrationBaseUrl('dev')).toBe(DEV_URL);
    });
  });

  describe('legacy fallback when runtime origin is absent', () => {
    it('returns dev URL when stage is dev and no override', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('dev')).toBe(DEV_URL);
    });

    it('returns prod URL when stage is prod and no override', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('prod')).toBe(PROD_URL);
    });

    it('returns fenji URL when stage is fenji', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('fenji')).toBe(FENJI_URL);
    });

    it('returns a relative override unchanged after stripping trailing slash', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('prod', '/integrationorigin/')).toBe('/integrationorigin');
    });

    it('returns an explicit absolute override when stage matches', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('fenji', FENJI_URL)).toBe(FENJI_URL);
    });

    it('does not let a canonical build-time URL pin a different runtime stage', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('prod', FENJI_URL)).toBe(PROD_URL);
      expect(resolveIntegrationBaseUrl('fenji', PROD_URL)).toBe(FENJI_URL);
    });

    it('keeps an explicit canonical URL when runtime stage is unavailable', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl(undefined, FENJI_URL)).toBe(FENJI_URL);
    });

    it('downgrades a prod override to dev when stage is non-prod/fenji', async () => {
      const { resolveIntegrationBaseUrl } = await loadFresh();
      expect(resolveIntegrationBaseUrl('dev', PROD_URL)).toBe(DEV_URL);
    });
  });

  describe('resolveIntegrationPublicBaseUrl', () => {
    it('maps the local integration proxy prefix to the stage public origin', async () => {
      const { resolveIntegrationPublicBaseUrl } = await loadFresh();
      expect(resolveIntegrationPublicBaseUrl('dev', '/integrationorigin')).toBe(DEV_URL);
    });

    it('strips integration proxy paths from absolute public origins', async () => {
      const { resolveIntegrationPublicBaseUrl } = await loadFresh();
      expect(
        resolveIntegrationPublicBaseUrl(
          'dev',
          'http://dev-integration.verdent.ai/integrationorigin',
        ),
      ).toBe(DEV_URL);
    });

    it('does not expose localhost origins as public callback URLs', async () => {
      (window as RuntimeWindow).__VERDENT_RUNTIME__ = {
        integrationOrigin: 'http://127.0.0.1:4530/integrationorigin',
      };
      const { resolveIntegrationPublicBaseUrl } = await loadFresh();
      expect(resolveIntegrationPublicBaseUrl('dev')).toBe(DEV_URL);
    });
  });
});
