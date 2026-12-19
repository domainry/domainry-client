import { t } from '@lingui/core/macro';
import { Switch } from '@verdent/design/v2';
import type { ComposioIntegrationItem } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  getManagerPluginsModel,
  isIntegrationUsable,
} from '../../models/ManagerPluginsModel';
import type { SessionModel } from '../../models/SessionModel';
import { ipcEvent } from '../../services/IPCService';
import {
  logManagerConfigClick,
  logManagerConfigDisplay,
} from '../ManagerConfig/logManagerConfig';
import { IntegrationSection } from '../SettingsPage/IntegrationSection';
import { getPluginDisplayName } from '../SettingsPage/pluginConstants';

interface ManagerPluginPanelProps {
  session: SessionModel;
  initialView?: 'installed' | 'recommended';
}

export const ManagerPluginPanel = observer(function ManagerPluginPanel({
  session,
  initialView = 'recommended',
}: ManagerPluginPanelProps) {
  const model = useMemo(() => getManagerPluginsModel(session.id), [session.id]);
  const displayReportedRef = useRef(false);

  useEffect(() => {
    void model.load();
    const reload = () => {
      void model.refresh();
    };
    const disposePluginChanged = ipcEvent.on('plugin:changed', reload);
    const disposeIntegrationChanged = ipcEvent.on('integration:changed', reload);
    return () => {
      disposePluginChanged();
      disposeIntegrationChanged();
    };
  }, [model]);

  const usablePlugins = model.installedPlugins.filter(isIntegrationUsable);
  const enabledCount = usablePlugins.filter(plugin => plugin.enabled).length;

  useEffect(() => {
    if (model.loading || displayReportedRef.current) return;
    displayReportedRef.current = true;
    logManagerConfigDisplay('plugin_section', session, { pluginEnabledCount: enabledCount });
  }, [enabledCount, model.loading, session]);

  const handleToggle = useCallback(
    (plugin: ComposioIntegrationItem, value: boolean) => {
      logManagerConfigClick('plugin_section', 'plugin_toggle', session, {
        pluginId: plugin.toolkitSlug,
        pluginName: getPluginDisplayName(plugin),
        toggleStatus: value ? 1 : 0,
      });
      void model.toggle(plugin.toolkitSlug, value);
    },
    [model, session],
  );

  const findManagerPlugin = useCallback(
    (item: ComposioIntegrationItem) =>
      model.installedPlugins.find(plugin => plugin.toolkitSlug === item.toolkitSlug),
    [model],
  );

  return (
    <div className='h-full min-h-0 text-black-clear-85-v2'>
      <IntegrationSection
        showStatusTabs
        showSearch
        showCategory
        emptyStateVariant='centered'
        initialCatalogTab={initialView}
        onSearchFocus={() =>
          logManagerConfigClick('plugin_section', 'plugin_search', session)
        }
        installedItemFilter={item => {
          const plugin = findManagerPlugin(item);
          return Boolean(plugin && isIntegrationUsable(plugin));
        }}
        renderInstalledAction={item => {
          const plugin = findManagerPlugin(item);
          if (!plugin) return null;
          return (
            <Switch
              size='sm'
              aria-label={t`Enable ${getPluginDisplayName(plugin)}`}
              isSelected={plugin.enabled}
              onValueChange={value => handleToggle(plugin, value)}
            />
          );
        }}
        onPluginInstall={plugin =>
          logManagerConfigClick('plugin_section', 'install_plugin', session, {
            pluginId: plugin.toolkitSlug,
            pluginName: getPluginDisplayName(plugin),
          })
        }
        onPluginAuthorize={plugin => model.toggle(plugin.toolkitSlug, true)}
        onPluginDelete={plugin =>
          logManagerConfigClick('plugin_section', 'delete_plugin', session, {
            pluginId: plugin.toolkitSlug,
            pluginName: getPluginDisplayName(plugin),
          })
        }
      />
    </div>
  );
});
