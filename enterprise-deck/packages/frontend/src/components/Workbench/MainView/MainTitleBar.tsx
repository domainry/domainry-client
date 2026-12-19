import { t } from '@lingui/core/macro';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import type { CSSProperties, ReactNode } from 'react';
import { Tooltip } from '@verdent/design/v2';

import { appController } from '../../../models/AppController';
import { isWindows } from '../../../utils/platform';
import { WindowsControls } from '../../TabBar/WindowsControls';
import { SidebarControls } from '../SidebarControls';
import type { WorkbenchModel } from '../WorkbenchModel';
import { MainRouteTabBar } from './MainRouteTabBar';

interface MainTitleBarProps {
  model: WorkbenchModel;
  children?: ReactNode;
  /** 仅作用于 children 区；spacer 区独立对齐 sidebar 顶部 padding */
  className?: string;
  /** 隐藏右侧 detail 折叠按钮槽位（交由外层自行渲染） */
  hideDetailControls?: boolean;
  /** 渲染在 children 右侧、detail 折叠按钮左侧的额外内容 */
  trailing?: ReactNode;
  detailControlsLeading?: ReactNode;
  sidebarControlsSlot?: 'start' | 'end';
  /** 右侧 side panel 打开时显示底部分割线，对齐右侧 panel 顶部 */
  hasRightPanel?: boolean;
}

/**
 * MainView 顶部栏统一容器。
 *
 * 左侧：sidebar 收起时自动长出区域承载 SidebarControls。
 *   - split 模式：148px（容纳完整控件组）
 *   - stack/mobile 模式：36px（仅展开按钮，避免占用主区横向空间）
 * 右侧：detail 收起时保留 40px 区域，对齐 Workbench 的稳定 DetailControls 层。
 */
export const MainTitleBar = observer(function MainTitleBar({
  model,
  children,
  className,
  hideDetailControls = false,
  trailing,
  detailControlsLeading,
  sidebarControlsSlot = 'start',
  hasRightPanel = false,
}: MainTitleBarProps) {
  // Stack 模式下 sidebar pane 始终 visible（抽屉常驻挂载），收起态用 drawerOpen 表达。
  // 这里把 stack 当作"始终视为 collapsed"来挂 SidebarControls 入口，否则窄屏下
  // 抽屉关闭后将无任何按钮可重新打开。
  const isStack = model.splitPanel.mode === 'stack';
  const sidebarCollapsed = isStack ? !model.splitPanel.drawerOpen : !model.splitPanel.isVisible('sidebar');
  const detailCollapsed = !model.isDetailOpen;
  const showDetailSlot = !hideDetailControls && !isStack;
  const usesLargeTitleBarControls =
    model.activeMainRoute.kind === 'manager-session' ||
    model.activeMainRoute.kind === 'project-task' ||
    model.activeMainRoute.kind === 'new-task';
  // The stack drawer overlays this title bar. Disable the background drag region
  // only while the drawer is open so it cannot intercept the drawer's controls.
  const childrenRegion = isStack && model.splitPanel.drawerOpen ? 'no-drag' : 'drag';
  const activeMainTabId = model.activeMainTabId;
  return (
    <div
      className={clsx(
        'flex h-11 shrink-0 items-center bg-background-deck-nav-background-v2',
        hasRightPanel && 'border-b-[1px] border-black-clear-4-v2',
      )}
    >
      {sidebarControlsSlot === 'start' && (isStack ? (
        // Stack/mobile: avoid the fixed 148px slot — that width is for the
        // split-mode SidebarControls (traffic lights + expand + search) and
        // wastes horizontal space on narrow viewports. Render the controls
        // inline at their natural width instead.
        sidebarCollapsed && (
          <div className='flex h-full flex-none items-center gap-1 pl-1 pr-1'>
            <SidebarControls model={model} />
          </div>
        )
      ) : (
        <div
          aria-hidden={!sidebarCollapsed}
          inert={!sidebarCollapsed}
          className='workbench-layout-width-transition flex h-full flex-none items-center overflow-hidden'
          style={{ width: sidebarCollapsed ? 120 : 0 }}
        >
          <div className='flex h-full w-[120px] shrink-0 items-center gap-1 pl-1 pr-2'>
            <SidebarControls model={model} />
          </div>
        </div>
      ))}
      <div
        className={clsx(
          'flex h-full min-w-0 flex-1 items-center',
          usesLargeTitleBarControls && !detailCollapsed && !trailing && 'pr-2',
          className,
        )}
        style={{ WebkitAppRegion: childrenRegion } as CSSProperties}
      >
        {activeMainTabId ? <MainRouteTabBar model={model} /> : children}
      </div>
      {sidebarCollapsed && sidebarControlsSlot === 'end' && (
        <div className='flex h-full flex-none items-center gap-1 pr-2'>
          <SidebarControls model={model} />
        </div>
      )}
      {showDetailSlot && detailCollapsed && detailControlsLeading && (
        <div
          className={trailing ? 'mr-1' : undefined}
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        >
          {detailControlsLeading}
        </div>
      )}
      {trailing && (
        <div
          className={detailCollapsed ? undefined : 'ml-1 pr-2'}
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        >
          {trailing}
        </div>
      )}
      {showDetailSlot && (
        <div
          aria-hidden={!detailCollapsed}
          className='flex h-full flex-none items-center overflow-hidden'
          style={{ width: detailCollapsed ? (usesLargeTitleBarControls ? 48 : 40) : 0 }}
        >
          <div
            className={clsx(
              'flex h-full shrink-0 items-center',
              usesLargeTitleBarControls ? 'w-12 pl-1 pr-3' : 'w-10 justify-center pr-[12px]',
            )}
          />
        </div>
      )}
      {isWindows() && detailCollapsed && (
        isStack ? (
          <div className='pr-2'>
            <WindowsControls />
          </div>
        ) : (
          <div className='w-[112px] shrink-0' />
        )
      )}
    </div>
  );
});
