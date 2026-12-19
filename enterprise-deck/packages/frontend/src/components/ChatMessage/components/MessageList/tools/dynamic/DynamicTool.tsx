import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ConnectorsIcon, McpIcon, SearchIcon } from '@verdent/design/icons';
import type { ComposioIntegrationItem } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';

import { appController } from '@/models/AppController';
import { getIntegrationCatalogModel } from '@/models/IntegrationCatalogModel';
import { getPluginIcon } from '@/components/SettingsPage/pluginConstants';
import { useTheme } from '@/components/ThemeContext';
import type { BaseToolProps } from '../../hooks/helpers';
import DefaultTool from '../default/DefaultTool';
import {
  getToolInvokePresentation,
  getToolSearchScope,
  readToolInvokeTarget,
  type ToolSearchScope,
} from './dynamicToolPresentation';

function getSearchLabel(scope: ToolSearchScope, isLoading: boolean): string {
  if (scope === 'plugin') {
    return isLoading ? t`Searching connector tools` : t`Searched connector tools`;
  }
  if (scope === 'mcp') {
    return isLoading ? t`Searching MCP tools` : t`Searched MCP tools`;
  }
  return isLoading ? t`Searching connector and MCP tools` : t`Searched connector and MCP tools`;
}

function PluginIcon({
  plugin,
  theme,
}: {
  plugin: ComposioIntegrationItem | null;
  theme: 'light' | 'dark';
}) {
  const icon = plugin ? getPluginIcon(plugin, theme) : '';
  if (icon) {
    return <img src={icon} alt='' className='size-3 shrink-0 rounded-[2px] object-contain' />;
  }
  return <ConnectorsIcon size={14} className='shrink-0 text-black-clear-45-v2' />;
}

export const DynamicToolSearch = ({ tool }: BaseToolProps) => {
  useLingui();
  const scope = getToolSearchScope(tool.toolInput);
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';

  return (
    <DefaultTool
      tool={tool}
      renderLabel={() => getSearchLabel(scope, isLoading)}
      icon={<SearchIcon size={14} className='text-black-clear-45-v2' />}
    />
  );
};

export const DynamicToolInvoke = observer(({ tool }: BaseToolProps) => {
  useLingui();
  const { theme } = useTheme();
  const catalogModel = getIntegrationCatalogModel(appController.user.userId ?? 'anonymous');

  useEffect(() => {
    void catalogModel.load().catch(() => undefined);
  }, [catalogModel]);

  const lifecycleTarget =
    typeof tool.displayName === 'string' &&
    (tool.displayName.startsWith('mcp_') || tool.displayName.startsWith('composio_'))
      ? tool.displayName
      : null;
  const persistedTarget =
    tool.toolName.startsWith('mcp_') || tool.toolName.startsWith('composio_')
      ? tool.toolName
      : null;
  const target = readToolInvokeTarget(tool.toolInput) ?? lifecycleTarget ?? persistedTarget;
  const presentation = target
    ? getToolInvokePresentation(target, catalogModel.catalog)
    : {
        source: 'unknown' as const,
        label: tool.toolName,
        plugin: null,
      };
  const icon =
    presentation.source === 'mcp' ? (
      <McpIcon size={14} className='shrink-0 text-black-clear-45-v2' />
    ) : (
      <PluginIcon plugin={presentation.plugin} theme={theme} />
    );

  return (
    <DefaultTool
      tool={tool}
      renderLabel={() => presentation.label}
      icon={icon}
      loadingIcon={icon}
    />
  );
});
