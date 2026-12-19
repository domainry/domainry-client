import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BUILTIN_TEMPLATES_MANIFEST_URL,
  DEV_BUILTIN_TEMPLATES_MANIFEST_URL,
  FENJI_BUILTIN_TEMPLATES_MANIFEST_URL,
  listProjectTemplates,
  localizeProjectTemplateSummary,
} from './projectTemplateApi';

const orchestratorApiConfigMocks = vi.hoisted(() => ({
  resolveConfigEnv: vi.fn<() => 'dev' | 'fenji' | 'online' | undefined>(),
}));

vi.mock('./orchestratorApiConfig', () => ({
  resolveConfigEnv: orchestratorApiConfigMocks.resolveConfigEnv,
}));

function stubManifestResponse(body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => body,
    })) satisfies typeof fetch,
  );
}

describe('projectTemplateApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    orchestratorApiConfigMocks.resolveConfigEnv.mockReset();
  });

  it('parses template i18n metadata from the CDN manifest', async () => {
    stubManifestResponse({
      data: {
        items: [
          {
            id: 'tpl-1',
            title: 'Canonical Title',
            description: 'Canonical description',
            i18n: {
              'zh-CN': {
                title: '中文标题',
                description: '中文描述',
              },
            },
            zip_url: 'https://example.com/template.zip',
          },
        ],
      },
    });

    const result = await listProjectTemplates();

    expect(fetch).toHaveBeenCalledWith(
      BUILTIN_TEMPLATES_MANIFEST_URL,
      expect.objectContaining({ method: 'GET' }),
    );
    expect(result.items[0]).toMatchObject({
      title: 'Canonical Title',
      description: 'Canonical description',
      displayTitle: 'Canonical Title',
      displayDescription: 'Canonical description',
      i18n: {
        'zh-CN': {
          title: '中文标题',
          description: '中文描述',
        },
      },
    });
  });

  it('fetches the prod manifest by default', async () => {
    orchestratorApiConfigMocks.resolveConfigEnv.mockReturnValue(undefined);
    stubManifestResponse({ data: { items: [] } });

    await listProjectTemplates();

    expect(fetch).toHaveBeenCalledWith(
      BUILTIN_TEMPLATES_MANIFEST_URL,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fetches the fenji manifest for the fenji runtime config env', async () => {
    orchestratorApiConfigMocks.resolveConfigEnv.mockReturnValue('fenji');
    stubManifestResponse({ data: { items: [] } });

    await listProjectTemplates();

    expect(fetch).toHaveBeenCalledWith(
      FENJI_BUILTIN_TEMPLATES_MANIFEST_URL,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fetches the dev manifest for the dev runtime config env', async () => {
    orchestratorApiConfigMocks.resolveConfigEnv.mockReturnValue('dev');
    stubManifestResponse({ data: { items: [] } });

    await listProjectTemplates();

    expect(fetch).toHaveBeenCalledWith(
      DEV_BUILTIN_TEMPLATES_MANIFEST_URL,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('uses the current locale text when the field is non-empty', () => {
    const localized = localizeProjectTemplateSummary(
      {
        id: 'tpl-1',
        title: 'Canonical Title',
        description: 'Canonical description',
        displayTitle: 'Canonical Title',
        displayDescription: 'Canonical description',
        i18n: {
          'zh-CN': {
            title: '中文标题',
            description: '中文描述',
          },
        },
        imageUrl: '',
        imageUrlDark: '',
        templateUrl: '',
        zipUrl: 'https://example.com/template.zip',
        createdAt: '',
      },
      'zh-CN',
    );

    expect(localized.displayTitle).toBe('中文标题');
    expect(localized.displayDescription).toBe('中文描述');
  });

  it('falls back directly to canonical fields when the current locale is missing', () => {
    const localized = localizeProjectTemplateSummary(
      {
        id: 'tpl-1',
        title: 'Canonical Title',
        description: 'Canonical description',
        i18n: {
          en: {
            title: 'English Title',
            description: 'English description',
          },
        },
        imageUrl: '',
        imageUrlDark: '',
        templateUrl: '',
        zipUrl: 'https://example.com/template.zip',
        createdAt: '',
      },
      'fr',
    );

    expect(localized.displayTitle).toBe('Canonical Title');
    expect(localized.displayDescription).toBe('Canonical description');
  });

  it('falls back by field when the current locale field is empty', () => {
    const localized = localizeProjectTemplateSummary(
      {
        id: 'tpl-1',
        title: 'Canonical Title',
        description: 'Canonical description',
        i18n: {
          'zh-CN': {
            title: '',
            description: '中文描述',
          },
        },
        imageUrl: '',
        imageUrlDark: '',
        templateUrl: '',
        zipUrl: 'https://example.com/template.zip',
        createdAt: '',
      },
      'zh-CN',
    );

    expect(localized.displayTitle).toBe('Canonical Title');
    expect(localized.displayDescription).toBe('中文描述');
  });
});
