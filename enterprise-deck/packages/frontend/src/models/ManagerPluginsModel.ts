import type { ComposioAuthorizeResult, ComposioIntegrationItem } from '@verdent/shared';
import { makeAutoObservable, observable, runInAction } from 'mobx';

import {
  createIntegrationApi,
  type IntegrationApi,
  integrationApi,
} from '../components/SettingsPage/pluginConstants';
import { ipcService } from '../services/IPCService';
import { appController } from './AppController';
import { getIntegrationCatalogModel } from './IntegrationCatalogModel';
import type { ModelTransport } from './modelTransport';
import { projectKey, type ProjectRef, type ProjectSourceKind } from './projectSource';

const PLUGIN_PICKER_RESULT_LIMIT = 10;
const SYSTEM_PLUGIN_TOOLKIT_SLUGS = new Set(['verdent_sites', 'verdent_website', 'verdent']);

export interface ManagerPluginItem extends ComposioIntegrationItem {
  enabled: boolean;
}

interface ProjectPluginScope {
  projectRef: ProjectRef;
  transport: Pick<ModelTransport, 'file' | 'integration'>;
  integrationApi: IntegrationApi;
}

interface PendingProjectPluginScope {
  projectSource: ProjectSourceKind;
  integrationApi: IntegrationApi;
}

function isSystemPluginToolkitSlug(toolkitSlug: string): boolean {
  return SYSTEM_PLUGIN_TOOLKIT_SLUGS.has(toolkitSlug);
}

function visiblePluginList(list: readonly ComposioIntegrationItem[]): ComposioIntegrationItem[] {
  return list.filter(plugin => !isSystemPluginToolkitSlug(plugin.toolkitSlug));
}

function ordinaryPluginWhitelistSlugs(plugins: ManagerPluginItem[]): string[] {
  return plugins
    .filter(plugin => plugin.enabled && !isSystemPluginToolkitSlug(plugin.toolkitSlug))
    .map(plugin => plugin.toolkitSlug);
}

export function isIntegrationUsable(item: ComposioIntegrationItem): boolean {
  return (
    item.authStatus === 'connected' || (!item.authRequired && item.authStatus === 'not_required')
  );
}

/**
 * Source of truth for Manager-session or Project plugin availability.
 *
 * Loads the shared complete Composio catalog and popular order. The
 * session- or project-scoped whitelist controls enabled state for installed,
 * usable entries; picker consumers derive a bounded suggestion/search view.
 *
 * Manager and Project models use separate caches, so their whitelist state
 * remains isolated.
 */
export class ManagerPluginsModel {
  plugins: ManagerPluginItem[] = [];
  loading = true;
  private installedToolkitSlugs = new Set<string>();
  private popularToolkitSlugs: string[] = [];
  private pendingProjectAllowedToolkitSlugs: string[] | null;
  private loaded = false;
  private loadPromise: Promise<void> | null = null;
  private refreshRequested = false;

  constructor(
    private readonly managerSessionId: string,
    private readonly projectScope?: ProjectPluginScope,
    private readonly pendingProjectScope?: PendingProjectPluginScope,
  ) {
    this.pendingProjectAllowedToolkitSlugs = pendingProjectScope ? [] : null;
    makeAutoObservable<this, 'pendingProjectScope' | 'projectScope'>(this, {
      pendingProjectScope: false,
      projectScope: false,
      plugins: observable.ref,
    });
  }

  get enabledPlugins(): ManagerPluginItem[] {
    return this.installedPlugins.filter(plugin => plugin.enabled && isIntegrationUsable(plugin));
  }

  get hasLoaded(): boolean {
    return this.loaded;
  }

  get installedPlugins(): ManagerPluginItem[] {
    return this.plugins.filter(plugin => this.installedToolkitSlugs.has(plugin.toolkitSlug));
  }

  get suggestedPlugins(): ManagerPluginItem[] {
    const installed = this.installedPlugins;
    if (installed.length >= PLUGIN_PICKER_RESULT_LIMIT) {
      return installed.slice(0, PLUGIN_PICKER_RESULT_LIMIT);
    }
    const installedSlugs = this.installedToolkitSlugs;
    const pluginBySlug = new Map(this.plugins.map(plugin => [plugin.toolkitSlug, plugin] as const));
    const result = [...installed];
    const shownSlugs = new Set(installedSlugs);
    for (const toolkitSlug of this.popularToolkitSlugs) {
      if (shownSlugs.has(toolkitSlug)) continue;
      const plugin = pluginBySlug.get(toolkitSlug);
      if (!plugin) continue;
      shownSlugs.add(toolkitSlug);
      result.push(plugin);
      if (result.length >= PLUGIN_PICKER_RESULT_LIMIT) break;
    }
    return result;
  }

  searchPlugins(query: string): ManagerPluginItem[] {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return this.suggestedPlugins;
    const matches = this.plugins.filter(plugin =>
      [plugin.displayName, plugin.toolkitSlug, plugin.description].some(value =>
        value.toLocaleLowerCase().includes(normalizedQuery),
      ),
    );
    const installed: ManagerPluginItem[] = [];
    const uninstalled: ManagerPluginItem[] = [];
    for (const plugin of matches) {
      if (this.installedToolkitSlugs.has(plugin.toolkitSlug)) installed.push(plugin);
      else uninstalled.push(plugin);
    }
    return [...installed, ...uninstalled].slice(0, PLUGIN_PICKER_RESULT_LIMIT);
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    await this.loadSnapshot(false);
  }

  async refresh(): Promise<void> {
    await this.loadSnapshot(true);
  }

  async refreshFromCatalogSnapshot(): Promise<void> {
    if (!this.loaded) return;
    try {
      const catalogModel = this.getCatalogModel();
      const allowed = await this.readAllowedPlugins();
      this.applyCatalogSnapshot(catalogModel.catalog, catalogModel.popular, allowed);
    } catch (error) {
      console.error('[ManagerPluginsModel] snapshot refresh failed', error);
    }
  }

  private async loadSnapshot(refreshCatalog: boolean): Promise<void> {
    if (refreshCatalog) this.refreshRequested = true;
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = (async () => {
      let nextRefreshCatalog = refreshCatalog;
      do {
        this.refreshRequested = false;
        await this.loadInternal(nextRefreshCatalog);
        nextRefreshCatalog = true;
      } while (this.refreshRequested);
    })();
    try {
      await this.loadPromise;
    } finally {
      this.loadPromise = null;
    }
  }

  private async loadInternal(refreshCatalog: boolean): Promise<void> {
    runInAction(() => {
      this.loading = true;
    });
    try {
      const catalogModel = this.getCatalogModel();
      const installedRefresh =
        refreshCatalog || !catalogModel.hasLoadedInstalled
          ? catalogModel.refreshInstalled().catch(error => {
              console.warn('[ManagerPluginsModel] installed refresh failed', error);
            })
          : Promise.resolve();
      const [, , allowed] = await Promise.all([
        refreshCatalog ? catalogModel.refresh() : catalogModel.load(),
        installedRefresh,
        this.readAllowedPlugins(),
      ]);
      this.applyCatalogSnapshot(catalogModel.catalog, catalogModel.popular, allowed);
    } catch (error) {
      console.error('[ManagerPluginsModel] load failed', error);
      runInAction(() => {
        if (!this.loaded) {
          this.installedToolkitSlugs = new Set();
          this.popularToolkitSlugs = [];
          this.plugins = [];
        }
      });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  private getCatalogModel() {
    const userId = appController.user.userId ?? 'anonymous';
    const projectSource =
      this.projectScope?.projectRef.source ?? this.pendingProjectScope?.projectSource;
    const catalogCacheScope = userId;
    return getIntegrationCatalogModel(
      catalogCacheScope,
      this.projectScope?.integrationApi ??
        this.pendingProjectScope?.integrationApi ??
        integrationApi,
    );
  }

  private applyCatalogSnapshot(
    list: readonly ComposioIntegrationItem[],
    popular: readonly ComposioIntegrationItem[],
    allowed: string[] | null,
  ): void {
    const visibleList = visiblePluginList(list);
    const allowedSet = allowed === null ? null : new Set(allowed);
    const installedToolkitSlugs = new Set(
      visibleList.filter(plugin => plugin.enabled).map(plugin => plugin.toolkitSlug),
    );
    runInAction(() => {
      this.installedToolkitSlugs = installedToolkitSlugs;
      this.popularToolkitSlugs = visiblePluginList(popular).map(plugin => plugin.toolkitSlug);
      this.plugins = visibleList.map(plugin => ({
        ...plugin,
        enabled:
          installedToolkitSlugs.has(plugin.toolkitSlug) &&
          isIntegrationUsable(plugin) &&
          (allowedSet === null || allowedSet.has(plugin.toolkitSlug)),
      }));
      this.loaded = true;
    });
  }

  async toggle(toolkitSlug: string, value: boolean): Promise<void> {
    if (isSystemPluginToolkitSlug(toolkitSlug)) return;
    const current = this.plugins.find(plugin => plugin.toolkitSlug === toolkitSlug);
    if (!current || (!value && !isIntegrationUsable(current))) return;

    const next = this.plugins.map(plugin =>
      plugin.toolkitSlug === toolkitSlug ? { ...plugin, enabled: value } : plugin,
    );
    const allowed = ordinaryPluginWhitelistSlugs(next);
    if (value) {
      void this.activateAndRefresh(toolkitSlug).catch(error => {
        console.warn('[ManagerPluginsModel] runtime refresh failed', error);
      });
    }
    try {
      await this.writeAllowedPlugins(allowed);
      runInAction(() => {
        this.plugins = next;
      });
    } catch (error) {
      console.error('[ManagerPluginsModel] persist whitelist failed', error);
      throw error;
    }
  }

  setEnabled(toolkitSlug: string, value: boolean): void {
    const next = this.plugins.map(p =>
      p.toolkitSlug === toolkitSlug ? { ...p, enabled: value } : p,
    );
    runInAction(() => {
      this.plugins = next;
    });
  }

  connect(toolkitSlug: string): Promise<ComposioAuthorizeResult> {
    const activationScope = this.projectScope
      ? {
          type: 'project' as const,
          projectId: this.projectScope.projectRef.projectId,
        }
      : undefined;
    return (
      this.projectScope?.integrationApi ??
      this.pendingProjectScope?.integrationApi ??
      integrationApi
    ).connect({
      toolkitSlug,
      ...(activationScope ? { activationScope } : {}),
    });
  }

  activateAndRefresh(toolkitSlug: string): Promise<unknown> {
    if (this.projectScope) {
      return this.projectScope.integrationApi.activateAndRefresh(toolkitSlug, {
        type: 'project',
        projectId: this.projectScope.projectRef.projectId,
      });
    }
    return (this.pendingProjectScope?.integrationApi ?? integrationApi).activateAndRefresh(
      toolkitSlug,
    );
  }

  async persist(): Promise<void> {
    const allowed = ordinaryPluginWhitelistSlugs(this.plugins);
    await this.writeAllowedPlugins(allowed);
  }

  async applyPendingSelectionToProject(
    projectRef: ProjectRef,
    transport: Pick<ModelTransport, 'file' | 'integration'>,
  ): Promise<boolean> {
    if (!this.pendingProjectScope || this.pendingProjectAllowedToolkitSlugs === null) {
      return false;
    }

    const allowed = [...this.pendingProjectAllowedToolkitSlugs];
    const projectIntegrationApi = createIntegrationApi(transport.integration);
    const activation = Promise.allSettled(
      allowed.map(toolkitSlug =>
        projectIntegrationApi.activateAndRefresh(toolkitSlug, {
          type: 'project',
          projectId: projectRef.projectId,
        }),
      ),
    );

    try {
      await transport.file.writeProjectPluginWhitelist(projectRef.projectId, allowed);
    } catch (error) {
      await activation;
      throw error;
    }

    const activationResults = await activation;
    for (const result of activationResults) {
      if (result.status === 'rejected') {
        console.warn('[ManagerPluginsModel] pending Project activation failed', result.reason);
      }
    }

    runInAction(() => {
      this.pendingProjectAllowedToolkitSlugs = null;
    });
    return true;
  }

  private async writeAllowedPlugins(allowed: string[]): Promise<void> {
    if (this.projectScope) {
      await this.projectScope.transport.file.writeProjectPluginWhitelist(
        this.projectScope.projectRef.projectId,
        allowed,
      );
      return;
    }
    if (this.pendingProjectScope) {
      runInAction(() => {
        this.pendingProjectAllowedToolkitSlugs = [...allowed];
      });
      return;
    }
    await ipcService.file.writeManagerPluginWhitelistForSession(this.managerSessionId, allowed);
  }

  private async readAllowedPlugins(): Promise<string[] | null> {
    if (!this.projectScope) {
      if (this.pendingProjectScope) return this.pendingProjectAllowedToolkitSlugs;
      return ipcService.file.readManagerPluginWhitelistForSession(this.managerSessionId);
    }
    return this.projectScope.transport.file.readProjectPluginWhitelist(
      this.projectScope.projectRef.projectId,
    );
  }

}

const managerPluginsModels = new Map<string, ManagerPluginsModel>();

export function createPendingProjectPluginsModel(
  projectSource: ProjectSourceKind,
  transport: Pick<ModelTransport, 'integration'>,
): ManagerPluginsModel {
  return new ManagerPluginsModel('', undefined, {
    projectSource,
    integrationApi: createIntegrationApi(transport.integration),
  });
}

/** Returns the single plugin model owned by a Manager session. */
export function getManagerPluginsModel(managerSessionId: string): ManagerPluginsModel {
  let model = managerPluginsModels.get(managerSessionId);
  if (!model) {
    model = new ManagerPluginsModel(managerSessionId);
    managerPluginsModels.set(managerSessionId, model);
  }
  return model;
}

const projectPluginsModels = new Map<string, ManagerPluginsModel>();

export function getProjectPluginsModel(
  projectRef: ProjectRef,
  transport: Pick<ModelTransport, 'file' | 'integration'>,
): ManagerPluginsModel {
  const key = projectKey(projectRef);
  let model = projectPluginsModels.get(key);
  if (!model) {
    model = new ManagerPluginsModel('', {
      projectRef,
      transport,
      integrationApi: createIntegrationApi(transport.integration, {
        projectSource: projectRef.source,
      }),
    });
    projectPluginsModels.set(key, model);
  }
  return model;
}

export async function refreshLocalPluginModelsFromCatalog(): Promise<void> {
  const localProjectModels = [...projectPluginsModels]
    .filter(([key]) => key.startsWith('local:project:'))
    .map(([, model]) => model);
  await Promise.all(
    [...managerPluginsModels.values(), ...localProjectModels].map(model =>
      model.refreshFromCatalogSnapshot(),
    ),
  );
}
