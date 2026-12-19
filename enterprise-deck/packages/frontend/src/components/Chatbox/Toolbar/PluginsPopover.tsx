import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  ArrowRightIcon,
  ConnectorsIcon,
  PlusAddIcon,
  SearchIcon,
  SetUpFloatIcon,
} from '@verdent/design/icons';
import { Switch, Tooltip } from '@verdent/design/v2';
import { Loader2 } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import { type ReactElement, useMemo, useState } from 'react';

import {
  isIntegrationUsable,
  type ManagerPluginItem,
  type ManagerPluginsModel,
} from '../../../models/ManagerPluginsModel';
import { getPluginDisplayName, getPluginIcon } from '../../SettingsPage/pluginConstants';
import { getPluginDescription } from '../../SettingsPage/pluginDescriptionI18n';
import { useTheme } from '../../ThemeContext';
import type { ChatboxController } from '../ChatboxController';

function PluginGlyph({
  plugin,
  theme,
}: {
  plugin: ManagerPluginItem;
  theme: 'light' | 'dark';
}) {
  const iconSrc = getPluginIcon(plugin, theme);
  const displayName = getPluginDisplayName(plugin);
  if (iconSrc) {
    return <img src={iconSrc} alt='' className='size-[14px] shrink-0 rounded-[2px] object-contain' />;
  }
  return (
    <div className='flex size-[14px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-6-v2 text-[9px] font-semibold leading-none text-black-clear-85-v2'>
      {displayName.charAt(0).toUpperCase()}
    </div>
  );
}

function PluginDescriptionPreview({
  plugin,
  children,
}: {
  plugin: ManagerPluginItem;
  children: ReactElement;
}) {
  const { i18n } = useLingui();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const description = getPluginDescription(plugin, i18n).trim();

  if (!description) return children;

  return (
    <Tooltip
      content={
        <div data-testid={`plugins-popover-description-${plugin.toolkitSlug}`}>
          {description}
        </div>
      }
      isOpen={isPreviewOpen}
      placement='right'
      triggerClassName='flex w-full'
      classNames={{ base: '!z-[100003]' }}
      style={{ zIndex: 100003 }}
    >
      <div
        className='w-full'
        onMouseEnter={() => setIsPreviewOpen(true)}
        onMouseLeave={() => setIsPreviewOpen(false)}
        onFocusCapture={() => setIsPreviewOpen(true)}
        onBlurCapture={() => setIsPreviewOpen(false)}
      >
        {children}
      </div>
    </Tooltip>
  );
}

function ConnectedRow({
  plugin,
  theme,
  onToggle,
}: {
  plugin: ManagerPluginItem;
  theme: 'light' | 'dark';
  onToggle: (value: boolean) => void;
}) {
  return (
    <PluginDescriptionPreview plugin={plugin}>
      <div className='flex h-[30px] w-full items-center gap-[4px] rounded-[8px] px-[6px] hover:bg-black-clear-4-v2'>
        <PluginGlyph plugin={plugin} theme={theme} />
        <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
          {getPluginDisplayName(plugin)}
        </span>
        <Switch
          size='sm'
          isSelected={plugin.enabled}
          onValueChange={onToggle}
          data-testid={`plugins-popover-plugin-${plugin.toolkitSlug}-toggle`}
        />
      </div>
    </PluginDescriptionPreview>
  );
}

function UnconnectedRow({
  plugin,
  theme,
  isLoading,
  onConnect,
}: {
  plugin: ManagerPluginItem;
  theme: 'light' | 'dark';
  isLoading: boolean;
  onConnect: () => void;
}) {
  return (
    <PluginDescriptionPreview plugin={plugin}>
      <button
        type='button'
        onClick={onConnect}
        disabled={isLoading}
        aria-label={t`Connect ${getPluginDisplayName(plugin)}`}
        data-testid={`plugins-popover-plugin-${plugin.toolkitSlug}-connect`}
        className='flex h-[30px] w-full items-center gap-[4px] rounded-[8px] px-[6px] outline-none hover:bg-black-clear-4-v2 disabled:cursor-wait disabled:opacity-60'
      >
        <PluginGlyph plugin={plugin} theme={theme} />
        <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
          {getPluginDisplayName(plugin)}
        </span>
        {isLoading ? (
          <Loader2 className='size-[14px] shrink-0 animate-spin text-black-clear-45-v2' />
        ) : (
          <span className='shrink-0 text-[12px] leading-[18px] text-black-clear-65-v2'>
            <Trans>Connect</Trans>
          </span>
        )}
      </button>
    </PluginDescriptionPreview>
  );
}

function PluginsSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className='relative mb-[4px] shrink-0 pb-[4px]'>
      <label className='flex h-[32px] items-center gap-[8px] px-[6px]'>
        <SearchIcon size={16} aria-hidden className='shrink-0 text-black-clear-45-v2' />
        <input
          type='search'
          autoFocus
          spellCheck={false}
          aria-label={t`Search connectors`}
          data-testid='plugins-popover-search'
          placeholder={t`Search connectors`}
          value={value}
          onChange={event => onChange(event.target.value)}
          className='bare-input min-w-0 flex-1 text-[12px] leading-[18px] text-black-clear-85-v2 placeholder:text-black-clear-45-v2'
        />
      </label>
      <span
        aria-hidden
        className='absolute -right-[6px] bottom-0 -left-[6px] border-t-[0.5px] border-black-clear-6-v2'
      />
    </div>
  );
}

function PluginFooterActions({
  onAddClick,
  onManageClick,
}: {
  onAddClick?: () => void;
  onManageClick: () => void;
}) {
  return (
    <div className='mt-[4px] flex shrink-0 flex-col gap-[2px] border-t-[0.5px] border-black-clear-6-v2 pt-[4px]'>
      {onAddClick ? (
        <button
          type='button'
          onClick={onAddClick}
          data-testid='plugins-popover-add'
          className='flex h-[32px] w-full items-center gap-[6px] rounded-[6px] px-[6px] text-black-clear-85-v2 outline-none hover:bg-black-clear-4-v2 focus-visible:bg-black-clear-4-v2'
        >
          <PlusAddIcon size={14} aria-hidden className='shrink-0' />
          <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px]'>
            <Trans>Add Connectors</Trans>
          </span>
          <ArrowRightIcon size={14} aria-hidden className='shrink-0 text-black-clear-45-v2' />
        </button>
      ) : null}
      <button
        type='button'
        onClick={onManageClick}
        data-testid='plugins-popover-manage'
        className='flex h-[32px] w-full items-center gap-[6px] rounded-[6px] px-[6px] text-black-clear-85-v2 outline-none hover:bg-black-clear-4-v2 focus-visible:bg-black-clear-4-v2'
      >
        <SetUpFloatIcon size={14} aria-hidden className='shrink-0' />
        <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px]'>
          <Trans>Manage Connectors</Trans>
        </span>
      </button>
    </div>
  );
}

export interface PluginsPopoverProps {
  controller: ChatboxController;
  vm: ManagerPluginsModel;
  onAddClick?: () => void;
  onManageClick: () => void;
  connectingToolkitSlugs: ReadonlySet<string>;
  onConnect: (toolkitSlug: string) => void;
  loadingMessage?: React.ReactNode;
}

export const PluginsPopover = observer(
  ({
    controller: _controller,
    vm,
    onAddClick,
    onManageClick,
    connectingToolkitSlugs,
    onConnect,
    loadingMessage,
  }: PluginsPopoverProps) => {
    const { theme } = useTheme();
    const [searchQuery, setSearchQuery] = useState('');
    const { connectedPlugins, unconnectedPlugins } = useMemo(() => {
      const connected: ManagerPluginItem[] = [];
      const unconnected: ManagerPluginItem[] = [];
      const installedToolkitSlugs = new Set(
        vm.installedPlugins.map(plugin => plugin.toolkitSlug),
      );
      const candidates = searchQuery.trim()
        ? vm.searchPlugins(searchQuery)
        : vm.suggestedPlugins;
      for (const plugin of candidates) {
        if (
          installedToolkitSlugs.has(plugin.toolkitSlug) &&
          isIntegrationUsable(plugin)
        ) {
          connected.push(plugin);
        }
        else unconnected.push(plugin);
      }
      return { connectedPlugins: connected, unconnectedPlugins: unconnected };
    }, [searchQuery, vm.installedPlugins, vm.plugins, vm.suggestedPlugins]);

    return (
      <div className='flex max-h-[356px] w-full flex-col'>
        <PluginsSearch value={searchQuery} onChange={setSearchQuery} />
        <OverlayScrollbarsComponent
          defer
          options={{ scrollbars: { autoHide: 'leave', autoHideDelay: 200 } }}
          className='min-h-0 max-h-[218px] w-full flex-1 overflow-hidden [contain:paint]'
        >
          {vm.loading ? (
            <div
              className='flex h-[64px] items-center justify-center gap-2 px-3 text-[12px] leading-[18px] text-black-clear-45-v2'
              role='status'
              aria-live='polite'
            >
              <Loader2 className='size-4 animate-spin text-black-clear-45-v2' />
              {loadingMessage}
            </div>
          ) : connectedPlugins.length > 0 || unconnectedPlugins.length > 0 ? (
            <div className='flex flex-col gap-[2px]'>
              {connectedPlugins.map(plugin => (
                <ConnectedRow
                  key={plugin.toolkitSlug}
                  plugin={plugin}
                  theme={theme}
                  onToggle={value => void vm.toggle(plugin.toolkitSlug, value)}
                />
              ))}
              {unconnectedPlugins.map(plugin => (
                <UnconnectedRow
                  key={plugin.toolkitSlug}
                  plugin={plugin}
                  theme={theme}
                  isLoading={connectingToolkitSlugs.has(plugin.toolkitSlug)}
                  onConnect={() => onConnect(plugin.toolkitSlug)}
                />
              ))}
            </div>
          ) : (
            <div className='flex h-[64px] items-center justify-center gap-[6px] px-[6px] text-[12px] leading-[18px] text-black-clear-45-v2'>
              {!searchQuery.trim() && (
                <ConnectorsIcon size={16} className='shrink-0 text-black-clear-25-v2' />
              )}
              {searchQuery.trim() ? <Trans>No results found</Trans> : <Trans>No connectors available</Trans>}
            </div>
          )}
        </OverlayScrollbarsComponent>
        <PluginFooterActions onAddClick={onAddClick} onManageClick={onManageClick} />
      </div>
    );
  },
);
