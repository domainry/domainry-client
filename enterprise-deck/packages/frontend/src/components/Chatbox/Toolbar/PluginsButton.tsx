import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ConnectorsIcon } from '@verdent/design/icons';
import { cn, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { appController } from '../../../models/AppController';
import {
  getManagerPluginsModel,
  getProjectPluginsModel,
  type ManagerPluginItem,
  type ManagerPluginsModel,
} from '../../../models/ManagerPluginsModel';
import { appViewModel } from '../../AppViewModel';
import { getPluginDisplayName, getPluginIcon } from '../../SettingsPage/pluginConstants';
import { useTheme } from '../../ThemeContext';
import type { ChatboxController } from '../ChatboxController';
import { PluginsPopover } from './PluginsPopover';

export interface PluginsButtonProps {
  controller: ChatboxController;
  /** Match the model controls when the composer enters its compact width. */
  isCompact?: boolean;
  /** Scope supplied by the owning composer to keep multiple Chatboxes distinct. */
  testIdPrefix?: string;
  tooltipPlacement?: 'top' | 'bottom';
  pluginsModel?: ManagerPluginsModel;
  /** Whether the host runtime can serve plugin reads without provisioning work. */
  refreshEnabled?: boolean;
  /** Request the host runtime when the user explicitly opens the plugin picker. */
  onRefreshRequest?: () => void;
  /** Optional host-owned context shown while plugin data is waiting for the runtime. */
  loadingMessage?: React.ReactNode;
}

// Cap on plugin icons rendered on the button trigger when 2+ plugins are on.
const MAX_TRIGGER_ICONS = 4;

function TriggerPluginIcon({
  plugin,
  theme,
}: {
  plugin: ManagerPluginItem;
  theme: 'light' | 'dark';
}) {
  const iconSrc = getPluginIcon(plugin, theme);
  const displayName = getPluginDisplayName(plugin);
  if (iconSrc) {
    return (
      <img src={iconSrc} alt='' className='size-[12px] shrink-0 rounded-[2px] object-contain' />
    );
  }
  return (
    <div className='flex size-[12px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-6-v2 text-[8px] font-semibold leading-none text-black-clear-85-v2'>
      {displayName.charAt(0).toUpperCase()}
    </div>
  );
}

export const PluginsButton = observer(
  ({
    controller,
    isCompact = false,
    testIdPrefix,
    tooltipPlacement = 'top',
    pluginsModel,
    refreshEnabled = true,
    onRefreshRequest,
    loadingMessage,
  }: PluginsButtonProps) => {
    useLingui();
    const { theme } = useTheme();

    const [isOpen, setIsOpen] = useState(false);
    const [connectingToolkitSlugs, setConnectingToolkitSlugs] = useState<ReadonlySet<string>>(
      () => new Set(),
    );
    const connectionPhasesRef = useRef(new Map<string, 'authorizing' | 'oauth'>());
    const managerSessionId = controller.managerSessionId;
    const projectId = controller.projectId;
    const projectSource = controller.projectSource;
    const projectTransport = controller.projectTransport;
    const projectEventSource = controller.projectEventSource;
    const pluginsTriggerTestId = testIdPrefix
      ? `${testIdPrefix}-plugins-trigger`
      : controller.managerMode
        ? `plugins-trigger-manager-${managerSessionId ?? 'none'}`
        : `plugins-trigger-project-${projectId ?? 'none'}`;
    const pluginsPopoverTestId = testIdPrefix
      ? `${testIdPrefix}-plugins-popover`
      : controller.managerMode
        ? `plugins-popover-manager-${managerSessionId ?? 'none'}`
        : `plugins-popover-project-${projectId ?? 'none'}`;
    const tooltipPlacementValue = tooltipPlacement === 'top' ? 'top-start' : 'bottom-start';

    const vm = useMemo(() => {
      if (pluginsModel) return pluginsModel;
      if (controller.managerMode) {
        return managerSessionId ? getManagerPluginsModel(managerSessionId) : null;
      }
      return projectId !== undefined
        ? getProjectPluginsModel({ source: projectSource, projectId }, projectTransport)
        : null;
    }, [
      controller.managerMode,
      managerSessionId,
      pluginsModel,
      projectId,
      projectSource,
      projectTransport,
    ]);

    useEffect(() => {
      if (!vm || !refreshEnabled) return;
      // The integrations page replaces the composer, so this component can
      // miss change events while a plugin is added or removed. Revalidate the
      // cached scoped model whenever the composer mounts again.
      void vm.refresh();
      const reload = () => {
        void vm.refresh();
      };
      const disposePluginChanged = projectEventSource.on('plugin:changed', reload);
      const disposeIntegrationChanged = projectEventSource.on('integration:changed', reload);
      return () => {
        disposePluginChanged();
        disposeIntegrationChanged();
      };
    }, [projectEventSource, refreshEnabled, vm]);

    const handleOpenChange = useCallback(
      (open: boolean) => {
        setIsOpen(open);
        if (open && !refreshEnabled) {
          onRefreshRequest?.();
        }
      },
      [onRefreshRequest, refreshEnabled],
    );

    useEffect(() => {
      const clearOAuthConnectingState = () => {
        const oauthToolkits = new Set<string>();
        for (const [toolkitSlug, phase] of connectionPhasesRef.current) {
          if (phase !== 'oauth') continue;
          oauthToolkits.add(toolkitSlug);
          connectionPhasesRef.current.delete(toolkitSlug);
        }
        if (oauthToolkits.size === 0) return;
        setConnectingToolkitSlugs(current => {
          const next = new Set(current);
          for (const toolkitSlug of oauthToolkits) next.delete(toolkitSlug);
          return next;
        });
      };
      window.addEventListener('focus', clearOAuthConnectingState);
      return () => window.removeEventListener('focus', clearOAuthConnectingState);
    }, []);

    const clearConnectingToolkit = useCallback((toolkitSlug: string) => {
      connectionPhasesRef.current.delete(toolkitSlug);
      setConnectingToolkitSlugs(current => {
        if (!current.has(toolkitSlug)) return current;
        const next = new Set(current);
        next.delete(toolkitSlug);
        return next;
      });
    }, []);

    // Shared wrapper: keep a stable 20px height across zero / single / multi
    // states so the button lines up with the neighbouring toolbar buttons
    // (Skills, Send, etc). Without an explicit height, the multi-icon state
    // would collapse to 12px + padding because there is no text baseline.
    const triggerWrapperClass = cn(
      'flex h-[20px] min-w-0 max-w-full items-center overflow-hidden rounded-[4px]',
      isCompact ? 'w-[20px] justify-center p-0' : 'gap-[4px] px-[4px]',
      'text-black-clear-65-v2 hover:bg-black-clear-4-v2',
    );

    const defaultTrigger = (
      <div data-toolbar-left-visible className={triggerWrapperClass}>
        <ConnectorsIcon size={14} className='shrink-0' />
        <span className='min-w-0 truncate text-[13px] leading-[20px] font-normal'>
          {t`Connectors`}
        </span>
      </div>
    );

    if (!vm || (controller.managerMode && !managerSessionId)) return null;

    const enabled = vm.enabledPlugins;

    let trigger: React.ReactNode;
    if (isCompact) {
      const selectedPlugin = enabled[0];
      trigger = (
        <div data-toolbar-left-visible className={triggerWrapperClass}>
          {selectedPlugin ? (
            <TriggerPluginIcon plugin={selectedPlugin} theme={theme} />
          ) : (
            <ConnectorsIcon size={14} className='shrink-0' />
          )}
        </div>
      );
    } else if (enabled.length === 1) {
      // Single enabled plugin: show its icon + display name.
      const only = enabled[0];
      trigger = (
        <div data-toolbar-left-visible className={triggerWrapperClass}>
          <TriggerPluginIcon plugin={only} theme={theme} />
          <span className='min-w-0 truncate text-[13px] leading-[20px] font-normal'>
            {getPluginDisplayName(only)}
          </span>
        </div>
      );
    } else if (enabled.length > 1) {
      // Multiple enabled plugins: stack up to 4 plugin icons (no text).
      const shown = enabled.slice(0, MAX_TRIGGER_ICONS);
      trigger = (
        <div data-toolbar-left-visible className={triggerWrapperClass}>
          {shown.map(plugin => (
            <TriggerPluginIcon key={plugin.toolkitSlug} plugin={plugin} theme={theme} />
          ))}
        </div>
      );
    } else {
      // Zero enabled plugins: default label with generic resource icon.
      trigger = defaultTrigger;
    }

    const fullProbeIconCount = enabled.length > 1 ? Math.min(enabled.length, MAX_TRIGGER_ICONS) : 1;
    const fullProbeIconSize = enabled.length === 0 ? 14 : 12;
    const fullProbeLabel =
      enabled.length === 0
        ? t`Connectors`
        : enabled.length === 1
          ? getPluginDisplayName(enabled[0])
          : undefined;
    const widthProbes = (
      <>
        <span
          aria-hidden
          data-toolbar-left-width-probe='full'
          className='pointer-events-none invisible absolute top-0 left-0 inline-flex h-[20px] w-max items-center gap-[4px] px-[4px] text-[13px] leading-[20px]'
        >
          {Array.from({ length: fullProbeIconCount }, (_, index) => (
            <span
              className='shrink-0'
              key={index}
              style={{ width: fullProbeIconSize, height: fullProbeIconSize }}
            />
          ))}
          {fullProbeLabel && <span>{fullProbeLabel}</span>}
        </span>
        <span
          aria-hidden
          data-toolbar-left-width-probe='compact'
          className='pointer-events-none invisible absolute top-0 left-0 size-[20px]'
        />
      </>
    );

    const openPluginCatalog = (catalogTab: 'recommended' | 'installed') => {
      setIsOpen(false);
      if (controller.managerMode && managerSessionId) {
        appController.managerSession.requestConfigure(managerSessionId, 'plugin', catalogTab);
      } else if (projectId !== undefined) {
        appController.router?.openIntegration?.(
          {
            source: projectSource,
            projectId,
          },
          catalogTab,
        );
      } else {
        appController.router?.openIntegration?.(undefined, catalogTab);
      }
    };

    const handleAddClick = () => openPluginCatalog('recommended');
    const handleManageClick = () => openPluginCatalog('installed');

    const handleConnect = async (toolkitSlug: string) => {
      if (connectionPhasesRef.current.has(toolkitSlug)) return;
      connectionPhasesRef.current.set(toolkitSlug, 'authorizing');
      setConnectingToolkitSlugs(current => new Set(current).add(toolkitSlug));
      try {
        const result = await vm.connect(toolkitSlug);
        if (!result.requiresAuthorization) {
          await vm.activateAndRefresh(toolkitSlug);
          await vm.refresh();
          clearConnectingToolkit(toolkitSlug);
          return;
        }
        connectionPhasesRef.current.set(toolkitSlug, 'oauth');
      } catch (error) {
        clearConnectingToolkit(toolkitSlug);
        appViewModel.showErrorToast(t`Failed to connect connector`, error);
      }
    };

    return (
      <Popover
        triggerScaleOnOpen={false}
        placement={tooltipPlacementValue}
        isOpen={isOpen}
        onOpenChange={handleOpenChange}
      >
        <PopoverTrigger>
          <button
            type='button'
            aria-label={t`Connectors`}
            data-toolbar-left-adaptive-control
            data-testid={pluginsTriggerTestId}
            className='relative flex min-w-[20px] max-w-full shrink items-center overflow-hidden outline-none ring-0'
          >
            <Tooltip
              content={
                controller.managerMode
                  ? t`Toggle connectors available to this Manager`
                  : t`Toggle connectors available to this project`
              }
              placement={tooltipPlacementValue}
              isDisabled={isOpen}
            >
              {trigger}
            </Tooltip>
            {widthProbes}
          </button>
        </PopoverTrigger>
        <PopoverContent
          className='popover-dropdown p-[6px] w-[240px]'
          aria-label={t`Connectors`}
          data-testid={pluginsPopoverTestId}
        >
          <PluginsPopover
            controller={controller}
            vm={vm}
            onAddClick={handleAddClick}
            onManageClick={handleManageClick}
            connectingToolkitSlugs={connectingToolkitSlugs}
            onConnect={toolkitSlug => void handleConnect(toolkitSlug)}
            loadingMessage={!refreshEnabled ? loadingMessage : undefined}
          />
        </PopoverContent>
      </Popover>
    );
  },
);
