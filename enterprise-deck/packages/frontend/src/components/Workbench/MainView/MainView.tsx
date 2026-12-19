import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { Activity, type ComponentType } from 'react';

import { ManagerSessionLoadingFallback } from '../../HomePage/ManagerSessionLoadingFallback';
import type { MainRoute } from '../types';
import type { WorkbenchModel } from '../WorkbenchModel';

import { mainRouteMap } from './mainRouteMap';

// map 自身强类型（新增 kind 会在 mainRouteMap.ts 编译报错）；
// 这里单次断言为统一形状的组件以绕开 TS 联合收敛限制。
type AnyMainRouteView = ComponentType<{ route: MainRoute; model: WorkbenchModel }>;
function resolveRetainedSurface(
  route: MainRoute,
): 'managers' | 'projects' | 'knowledge' | null {
  if (route.kind === 'manager-session') return 'managers';
  if (route.kind === 'project-task') return 'projects';
  if (route.kind === 'knowledge-bases') return 'knowledge';
  return null;
}

interface Props {
  model: WorkbenchModel;
  fillWorkspace?: boolean;
}

export const MainView = observer(function MainView({ model, fillWorkspace = false }: Props) {
  const route = model.activeMainRoute;
  const activeSurface = model.shouldRenderManagerLoading
    ? null
    : resolveRetainedSurface(route);

  const TransientView = !activeSurface
    ? (mainRouteMap[route.kind] as AnyMainRouteView)
    : null;

  return (
    <div
      className={clsx(
        'relative flex h-full w-full flex-col overflow-hidden',
        fillWorkspace
          ? 'bg-background-deck-nav-background-v2'
          : 'bg-background-manager-background-v2',
        !fillWorkspace && 'border-l-[0.5px] border-black-clear-10-v2',
      )}
    >
      {(['managers', 'projects', 'knowledge'] as const).map(surface => {
        const surfaceRoute =
          activeSurface === surface
            ? route
            : surface === 'managers'
              ? model.retainedManagerRoute
              : surface === 'projects'
                ? model.retainedProjectRoute
                : model.retainedKnowledgeRoute;
        if (!surfaceRoute) return null;
        const SurfaceView = mainRouteMap[surfaceRoute.kind] as AnyMainRouteView;
        const isActive = activeSurface === surface;
        if (surface === 'managers' || surface === 'knowledge') {
          // Allotment owns an imperative SplitView whose effect lifecycle is not
          // restartable. Keep that layout shell mounted and let the Manager view
          // place Activity boundaries around the business content inside its panes.
          // Knowledge must also stay mounted while an add-selection request switches
          // to chat, otherwise the Webview disappears before its async result receipt.
          return (
            <div
              key={surface}
              className={
                isActive
                  ? 'absolute inset-0 flex min-h-0 w-full flex-col'
                  : 'pointer-events-none invisible absolute inset-0 flex min-h-0 w-full flex-col'
              }
            >
              <SurfaceView route={surfaceRoute} model={model} />
            </div>
          );
        }
        return (
          <Activity key={surface} mode={isActive ? 'visible' : 'hidden'}>
            <div className='flex h-full min-h-0 w-full flex-col'>
              <SurfaceView route={surfaceRoute} model={model} />
            </div>
          </Activity>
        );
      })}
      {!activeSurface &&
        (model.shouldRenderManagerLoading ? (
          <ManagerSessionLoadingFallback />
        ) : TransientView ? (
          <TransientView route={route} model={model} />
        ) : null)}
    </div>
  );
});
