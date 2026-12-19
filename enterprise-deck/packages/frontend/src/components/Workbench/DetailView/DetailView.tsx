import { observer } from 'mobx-react-lite';
import type { ComponentType, CSSProperties, ReactNode } from 'react';
import { appController } from '../../../models/AppController';
import { isWindows } from '../../../utils/platform';
import { appViewModel } from '../../AppViewModel';
import { WindowsControls } from '../../TabBar/WindowsControls';
import { DetailControls, WorkbenchTitleBarControlsSpacer } from '../DetailControls';
import type { DetailRoute, ExtensionRouteKind } from '../types';
import type { WorkbenchModel } from '../WorkbenchModel';

import { detailRouteMap } from './detailRouteMap';
import { ExtensionAddTabButton } from './views/extension/ExtensionAddTabButton';
import { ExtensionTabBar } from './views/extension/ExtensionTabBar';

type AnyDetailRouteView = ComponentType<{ route: DetailRoute; model: WorkbenchModel }>;

const isExtensionKind = (kind: string): kind is ExtensionRouteKind => kind.startsWith('extension-');

interface Props {
  model: WorkbenchModel;
  detailControlsLeading?: ReactNode;
}

export const DetailView = observer(function DetailView({
  model,
  detailControlsLeading,
}: Props) {
  // Fallback when no explicit detail route is set, OR the persisted kind is
  // no longer in `detailRouteMap` (e.g. a removed/renamed kind left in
  // localStorage). Without this fallback, the right pane would silently
  // render empty.
  const persisted = model.activeDetailRoute;
  const persistedView = persisted
    ? (detailRouteMap[persisted.kind] as AnyDetailRouteView | undefined)
    : undefined;
  const route: DetailRoute =
    persisted && persistedView ? persisted : { kind: 'extension-launcher' };

  const View = detailRouteMap[route.kind] as AnyDetailRouteView | undefined;
  const isExtension = isExtensionKind(route.kind);
  const showExtensionTabBar = isExtension && route.kind !== 'extension-launcher';
  const routeScopeKey =
    'tabId' in route ? route.tabId : 'projectId' in route ? route.projectId : '';
  const needTrafficLightSpacer =
    (model.splitPanel.mode === 'stack' ||
      (model.isDetailFullscreen && !model.isSidebarEffectivelyVisible)) &&
    !isWindows();
  const trafficLightWidth = appViewModel.isFullScreen ? 8 : 80;

  if (!View) {
    // Defensive: unreachable because the fallback above guarantees a valid kind.
    return null;
  }

  return (
    <div className='flex h-full w-full flex-col overflow-hidden border-l-[0.5px] border-black-clear-10-v2 bg-background-manager-background-v2'>
      {showExtensionTabBar ? (
        <ExtensionTabBar
          activeKind={route.kind as ExtensionRouteKind}
          model={model}
          detailControlsLeading={detailControlsLeading}
        />
      ) : (
        <div
          className='flex items-center gap-1 px-3 py-2'
          style={{ WebkitAppRegion: 'drag' } as CSSProperties}
        >
          {needTrafficLightSpacer ? (
            <div
              className='h-8 flex-none transition-[width] duration-300'
              style={{ width: trafficLightWidth }}
            />
          ) : null}
          <div
            className='flex items-center gap-1'
            style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
          >
            <ExtensionAddTabButton model={model} />
          </div>
          <div className='flex-1' />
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
      )}
      <div className='flex flex-1 min-h-0 overflow-hidden'>
        <View key={`${route.kind}-${routeScopeKey}`} route={route} model={model} />
      </div>
    </div>
  );
});
