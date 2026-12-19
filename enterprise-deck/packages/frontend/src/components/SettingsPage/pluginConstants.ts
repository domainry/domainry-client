import type {
  ComposioActivationScope,
  ComposioAuthorizeRequest,
  ComposioAuthorizeResult,
  ComposioDisconnectRequest,
  ComposioDisconnectResult,
  ComposioIntegrationCategory,
  ComposioIntegrationItem,
  ComposioIntegrationListPage,
  ComposioIntegrationListRequest,
} from '@verdent/shared';

import { ipcService } from '../../services/IPCService';

type PluginIconOverride =
  | string
  | {
      light?: string;
      dark?: string;
    };

const PLUGIN_ICON_OVERRIDES: Record<string, PluginIconOverride> = {
  github: {
    light: './integration-icons/github.svg',
    dark: './integration-icons/github-dark.svg',
  },
  stripe: {
    light: './integration-icons/stripe-blurple.svg',
    dark: './integration-icons/stripe-dark.svg',
  },
  vercel: {
    light: './integration-icons/vercel.svg',
    dark: './integration-icons/vercel-dark.svg',
  },
  supabase: './integration-icons/supabase-icon.png',
};

export type IntegrationApi = {
  getCachedCatalog: () => Promise<ComposioIntegrationItem[]>;
  listInstalled: () => Promise<ComposioIntegrationItem[]>;
  listPopular: () => Promise<ComposioIntegrationItem[]>;
  listPopularToolkitSlugs: () => Promise<string[]>;
  list: (input?: ComposioIntegrationListRequest) => Promise<ComposioIntegrationListPage>;
  categories: () => Promise<ComposioIntegrationCategory[]>;
  authorize: (input: ComposioAuthorizeRequest) => Promise<ComposioAuthorizeResult>;
  connect: (input: ComposioAuthorizeRequest) => Promise<ComposioAuthorizeResult>;
  disconnect: (input: ComposioDisconnectRequest) => Promise<ComposioDisconnectResult>;
  activateAndRefresh: (
    toolkitSlug: string,
    activationScope?: ComposioActivationScope,
  ) => Promise<unknown>;
};

export type IntegrationTransport = Omit<IntegrationApi, 'connect'>;

export interface IntegrationApiOptions {
  projectSource?: 'local' | 'cloud';
}

const rawIntegrationApi = (ipcService as unknown as { integration: IntegrationTransport })
  .integration;

export function createIntegrationApi(
  transport: IntegrationTransport,
  options: IntegrationApiOptions = {},
): IntegrationApi {
  const authorize = (input: ComposioAuthorizeRequest) => transport.authorize(input);

  return {
    getCachedCatalog: () => transport.getCachedCatalog(),
    listInstalled: () => transport.listInstalled(),
    listPopular: () => transport.listPopular(),
    listPopularToolkitSlugs: () => transport.listPopularToolkitSlugs(),
    list: input => transport.list(input),
    categories: () => transport.categories(),
    authorize,
    disconnect: input => transport.disconnect(input),
    connect: async input => {
      const result = await authorize(input);
      if (result.requiresAuthorization) await ipcService.file.openExternal(result.redirectUrl);
      return result;
    },
    activateAndRefresh: (toolkitSlug, activationScope) =>
      transport.activateAndRefresh(toolkitSlug, activationScope),
  };
}

export const integrationApi = createIntegrationApi(rawIntegrationApi);

export async function listAllIntegrations(
  input: ComposioIntegrationListRequest = {},
): Promise<ComposioIntegrationItem[]> {
  const { cursor: initialCursor, ...query } = input;
  const items: ComposioIntegrationItem[] = [];
  let cursor = initialCursor;

  do {
    const page = await integrationApi.list({
      ...query,
      ...(cursor ? { cursor } : {}),
    });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);

  return items;
}

export function getPluginDisplayName(plugin: {
  name?: string;
  toolkitSlug?: string;
  displayName?: string;
}): string {
  return plugin.displayName ?? plugin.toolkitSlug ?? plugin.name ?? '';
}

export function getPluginIcon(
  plugin: {
    name?: string;
    toolkitSlug?: string;
    logo?: string | null;
    darkLogo?: string | null;
    composerIcon?: string | null;
    composerIconDark?: string | null;
  },
  theme: 'light' | 'dark' = 'light',
): string {
  const override = PLUGIN_ICON_OVERRIDES[plugin.name ?? plugin.toolkitSlug ?? ''];
  const themedOverride =
    typeof override === 'string'
      ? override
      : theme === 'dark'
        ? (override?.dark ?? override?.light)
        : (override?.light ?? override?.dark);
  const exactThemeLogo = theme === 'dark' ? plugin.darkLogo : plugin.logo;
  const fallbackThemeLogo = theme === 'dark' ? plugin.logo : plugin.darkLogo;
  const themedComposerIcon =
    theme === 'dark'
      ? (plugin.composerIconDark ?? plugin.composerIcon)
      : (plugin.composerIcon ?? plugin.composerIconDark);
  return exactThemeLogo ?? themedOverride ?? fallbackThemeLogo ?? themedComposerIcon ?? '';
}
