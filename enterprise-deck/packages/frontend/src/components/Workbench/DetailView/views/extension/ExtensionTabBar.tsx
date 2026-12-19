import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Tooltip } from '@verdent/design';
import {
  ClosureIcon,
  DocumentIcon,
  PlanIcon,
  RobotIcon,
  TerminalIcon,
  Website3Icon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { CSSProperties, ReactNode } from 'react';

import { isWindows } from '../../../../../utils/platform';
import { appViewModel } from '../../../../AppViewModel';
import { WindowsControls } from '../../../../TabBar/WindowsControls';
import { DetailControls, WorkbenchTitleBarControlsSpacer } from '../../../DetailControls';
import type { ExtensionRouteKind } from '../../../types';
import type { WorkbenchModel } from '../../../WorkbenchModel';
import { ExtensionAddTabButton } from './ExtensionAddTabButton';
import { ScrollableTabStrip } from './ScrollableTabStrip';

type HeaderExtensionRouteKind = Exclude<ExtensionRouteKind, 'extension-launcher'>;

type TabDef = {
  id: string;
  kind: HeaderExtensionRouteKind;
  icon: React.ReactNode;
  tooltip: string;
  payload?: Record<string, unknown>;
  expandedLabel?: string;
  showBadge?: boolean;
};

const HeaderTab = ({
  tab,
  active,
  onClick,
  onClose,
}: {
  tab: TabDef;
  active: boolean;
  onClick: () => void;
  onClose: () => void;
}) => (
  <Tooltip content={tab.tooltip} placement='bottom' delay={500}>
    <button
      type='button'
      onClick={onClick}
      data-tab-scroll-item-id={tab.id}
      className={cn(
        'group relative flex h-8 shrink-0 items-center justify-center gap-1 rounded-[8px] px-2 text-[14px] font-normal leading-[22px] transition-colors',
        active
          ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
          : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2',
      )}
    >
      <span className='flex size-4 items-center justify-center group-hover:hidden'>{tab.icon}</span>
      <span
        className={cn(
          'hidden size-4 items-center justify-center rounded-[4px] text-black-clear-45-v2 transition-colors hover:bg-black-clear-6-v2 hover:text-black-clear-65-v2',
          'group-hover:flex',
        )}
        onClick={event => {
          event.stopPropagation();
          onClose();
        }}
      >
        <ClosureIcon size={12} />
      </span>
      {tab.expandedLabel && (
        <span className='max-w-[220px] truncate text-[14px] font-normal leading-[22px] text-current'>
          {tab.expandedLabel}
        </span>
      )}
      {tab.showBadge && !active && (
        <span className='absolute top-0.5 right-0.5 size-1.5 rounded-full bg-black-clear-85-v2' />
      )}
    </button>
  </Tooltip>
);

type HeaderTabKind = HeaderExtensionRouteKind;

function withEditorContext(tab: TabDef): TabDef {
  if (tab.kind !== 'extension-editor' || tab.payload?.editorMode !== 'subagent') {
    return tab;
  }

  return {
    ...tab,
    icon: <RobotIcon size={16} />,
    tooltip: t`Subagent`,
    expandedLabel: t`Subagent`,
  };
}

function withSourceDocumentContext(tab: TabDef): TabDef {
  const title = tab.payload?.title;
  if (tab.kind !== 'extension-browser' || !tab.payload?.sourceDocument || typeof title !== 'string') {
    return tab;
  }

  return {
    ...tab,
    icon: <DocumentIcon size={16} />,
    tooltip: title,
    expandedLabel: title,
  };
}

function withKnowledgeContext(tab: TabDef): TabDef {
  const title = tab.payload?.title;
  if (tab.kind !== 'extension-knowledge' || typeof title !== 'string') return tab;
  return {
    ...tab,
    icon: <DocumentIcon size={16} />,
    tooltip: title,
    expandedLabel: title,
  };
}

interface ExtensionTabBarProps {
  activeKind: ExtensionRouteKind;
  model: WorkbenchModel;
  detailControlsLeading?: ReactNode;
}

export const ExtensionTabBar = observer(
  ({ activeKind, model, detailControlsLeading }: ExtensionTabBarProps) => {
    useLingui();

    const longRunPulseSessionContext = model.longRunPulseSessionContext;
    const activeMainRoute = model.activeMainRoute;
    const tabs: TabDef[] = [
      ...(longRunPulseSessionContext
        ? [
            {
              id: 'extension-longrun-pulse',
              kind: 'extension-longrun-pulse' as const,
              icon: <PlanIcon size={16} />,
              tooltip: t`Pulse`,
              payload: { sessionId: longRunPulseSessionContext.sessionId },
            },
          ]
        : []),
      {
        id: 'extension-browser',
        kind: 'extension-browser',
        icon: <Website3Icon size={16} />,
        tooltip: t`Browser`,
        expandedLabel: t`Browser`,
      },
      {
        id: 'extension-editor',
        kind: 'extension-editor',
        icon: <DocumentIcon size={16} />,
        tooltip: t`Files`,
        expandedLabel: t`Files`,
      },
      {
        id: 'extension-terminal',
        kind: 'extension-terminal',
        icon: <TerminalIcon size={16} />,
        tooltip: t`Terminal`,
        expandedLabel: t`Terminal`,
      },
      {
        id: 'extension-knowledge',
        kind: 'extension-knowledge',
        icon: <DocumentIcon size={16} />,
        tooltip: t`Knowledge`,
        expandedLabel: t`Knowledge`,
      },
    ];

    const tabByKind = new Map(tabs.map(tab => [tab.kind, tab]));
    const activeHeaderKind = activeKind as HeaderTabKind;
    const activeTabId = model.activeDetailRoute
      ? model.getDetailTabId(model.activeDetailRoute)
      : activeKind;
    const openTabs: TabDef[] = model.extensionDetailTabs.flatMap(tab => {
      const definition = tabByKind.get(tab.kind);
      if (!definition) return [];
      return [
        withKnowledgeContext(
          withSourceDocumentContext(
            withEditorContext({
              ...definition,
              id: tab.id,
              payload: tab.payload ?? definition.payload,
            }),
          ),
        ),
      ];
    });
    if (!model.extensionDetailTabs.some(tab => tab.id === activeTabId)) {
      const activeDefinition = tabByKind.get(activeHeaderKind);
      if (activeDefinition) {
        openTabs.push(activeDefinition);
      }
    }

    // Only reserve macOS traffic-light space when the detail pane reaches the
    // window's leading edge. In split mode, a visible sidebar already provides
    // that clearance even while the detail pane is fullscreen.
    const isStack = model.splitPanel.mode === 'stack';
    const needTrafficLightSpacer =
      (isStack || (model.isDetailFullscreen && !model.isSidebarEffectivelyVisible)) && !isWindows();
    const trafficLightWidth = appViewModel.isFullScreen ? 8 : 80;

    return (
      <div
        className='flex h-12 items-center gap-1 border-b-[0.5px] border-black-clear-10-v2 px-2'
        style={{ WebkitAppRegion: isStack ? 'no-drag' : 'drag' } as CSSProperties}
      >
        {needTrafficLightSpacer && (
          <div
            className='h-8 flex-none transition-[width] duration-300'
            style={{ width: trafficLightWidth }}
          />
        )}
        <ScrollableTabStrip
          className='flex-1'
          contentClassName='gap-1'
          activeItemId={activeTabId}
          deferMeasurement={model.splitPanel.animating}
        >
          <div
            className='flex items-center gap-1'
            style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
          >
            {openTabs.map(tab => (
              <HeaderTab
                key={tab.id}
                tab={tab}
                active={activeTabId === tab.id}
                onClick={() => model.openDetail(tab.kind, tab.payload ?? {})}
                onClose={() => model.closeExtensionDetailTab(tab.id)}
              />
            ))}
            <ExtensionAddTabButton model={model} />
          </div>
        </ScrollableTabStrip>
        <div
          className='flex items-center gap-1'
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        >
          {detailControlsLeading}
          {model.splitPanel.mode === 'stack' ? (
            <DetailControls model={model} />
          ) : (
            <WorkbenchTitleBarControlsSpacer model={model} />
          )}
        </div>
        {isWindows() && model.splitPanel.mode === 'stack' ? <WindowsControls /> : null}
      </div>
    );
  },
);
