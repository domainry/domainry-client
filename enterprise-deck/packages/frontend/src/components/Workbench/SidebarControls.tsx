import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  BackIcon,
  ClosureIcon,
  LeftFillIcon,
  SearchIcon,
  SideNavigationIcon,
} from '@verdent/design/icons';
import { IconButton, ShortcutTooltipContent } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';

import { appController } from '../../models/AppController';
import { conversationSearchService } from '../../services/ConversationSearch';
import { isWindows } from '../../utils/platform';
import { viewportStore } from '../../utils/viewport';
import { appViewModel } from '../AppViewModel';
import { WindowMenu } from '../TabBar/WindowMenu';
import { useWorkbenchSidebarTransition } from './WorkbenchLayoutTransition';
import type { WorkbenchModel } from './WorkbenchModel';

interface SidebarControlsProps {
  model: WorkbenchModel;
  showSearch?: boolean;
}

interface WorkbenchSearchButtonProps {
  className: string;
}

// Routes that own a chatbox / message stream — these surface the regular
// "expand sidebar" entry on mobile. Anything else (Skills, Templates, etc.)
// gets a Back button instead per Figma 3602:36689.
function isChatRouteKind(kind: string): boolean {
  return kind === 'manager-session' || kind === 'project-task' || kind === 'new-task';
}

/**
 * Sidebar 控制区：traffic lights 让位 + 展开/收起；收起态保留搜索按钮。
 * 展开态时挂在 SidebarView 顶部，搜索按钮由 SidebarView 的品牌行承载；
 * 收起态时挂在 MainTitleBar 左侧。
 * Mobile（抽屉铺满全屏时）：抽屉打开态下用 `×` 代替向左的箭头，对齐 Figma。
 * Mobile + 非对话流页面（Skills 等）：换成 Back 按钮回到上一路由。
 */
export function WorkbenchSearchButton({ className }: WorkbenchSearchButtonProps) {
  useLingui();
  const searchShortcut = appController.shortcut.format('workbench.action.globalSearch');

  return (
    <IconButton
      icon={<SearchIcon />}
      aria-label={searchShortcut ? `${t`Search`} (${searchShortcut})` : t`Search`}
      tooltip={<ShortcutTooltipContent label={t`Search`} shortcut={searchShortcut} />}
      className={className}
      onClick={() => conversationSearchService.show()}
    />
  );
}

export const SidebarControls = observer(function SidebarControls({
  model,
  showSearch = true,
}: SidebarControlsProps) {
  useLingui();
  const runSidebarTransition = useWorkbenchSidebarTransition();
  // Stack 模式：sidebar pane 恒 visible，开/合靠 drawerOpen 表达。
  const isStack = model.splitPanel.mode === 'stack';
  const collapsed = isStack ? !model.splitPanel.drawerOpen : !model.splitPanel.isVisible('sidebar');
  // Mobile 抽屉打开态：抽屉铺满屏幕，按钮语义从"折叠侧栏"变成"关闭抽屉"，
  // 图标用 closure 与 Figma 设计对齐。其余形态保留原 LeftFillIcon。
  const isMobile = viewportStore.isMobile;
  const isMobileDrawerOpen = isMobile && isStack && !collapsed;
  const showMobileBack =
    isMobile && isStack && collapsed && !isChatRouteKind(model.activeMainRoute.kind);
  // Mobile + 对话流页面（new-task / project-task / manager-session）的 sidebar 收起态：
  // 用 Figma 3602:40632 的「框选侧栏」按钮替代默认 IconButton（LeftFillIcon）。
  // 视觉与 Back 按钮一致：28x28、1px border、6px 圆角、阴影。
  const showMobileSidebarFrame =
    isMobile && isStack && collapsed && isChatRouteKind(model.activeMainRoute.kind);
  const iconButtonClassName =
    model.activeMainRoute.kind === 'manager-session' ||
    model.activeMainRoute.kind === 'project-task' ||
    model.activeMainRoute.kind === 'new-task'
      ? '!size-8 rounded-[8px] data-[hover=true]:bg-background-deck-leftbutton-v2'
      : 'rounded-[6px] data-[hover=true]:bg-background-deck-leftbutton-v2';
  const sidebarLabel = isMobileDrawerOpen
    ? t`Close`
    : collapsed
      ? t`Expand sidebar`
      : t`Collapse sidebar`;
  const sidebarShortcut = appController.shortcut.format('workbench.sidebar.toggle');
  const iconButtonColorClassName =
    'text-black-clear-65-v2 data-[hover=true]:text-black-clear-85-v2';

  const trafficLightStyle: CSSProperties = {
    WebkitAppRegion: 'drag',
    width: appViewModel.isFullScreen ? 8 : 80,
  } as CSSProperties;

  const handleBack = () => {
    // Prefer the previous route if it exists; otherwise fall back to the
    // mobile-friendly entry surface (new-task in web; manager-session in desktop).
    const previous = model.previousMainRoute;
    if (previous && previous.kind !== model.activeMainRoute.kind) {
      if (previous.kind === 'project-task') model.openProjectTaskRoute(previous);
      else model.openMain(previous.kind, previous);
      return;
    }
    model.openMain('new-task', {});
  };
  const handleToggleSidebar = () => {
    runSidebarTransition(() => model.toggleSidebar());
  };

  return (
    <>
      {!isWindows() && (
        <div className='h-11 flex-none transition-[width] duration-300' style={trafficLightStyle} />
      )}
      {isWindows() && <WindowMenu />}

      <div className='flex items-center gap-1' style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
        {showMobileBack ? (
          <button
            type='button'
            aria-label={t`Back`}
            onClick={handleBack}
            className='flex h-7 items-center gap-1 rounded-[6px] border border-black-clear-6-v2 bg-black-clear-2-v2 px-1.5 text-black-clear-85-v2 shadow-[0_2px_4px_0_rgba(0,0,0,0.1)] hover:bg-background-deck-leftbutton-v2'
          >
            <BackIcon className='size-4' />
            <span className='text-[14px] font-medium leading-[22px]'>Back</span>
          </button>
        ) : showMobileSidebarFrame ? (
          <button
            type='button'
            aria-label={t`Expand sidebar`}
            onClick={handleToggleSidebar}
            className='flex size-7 items-center justify-center rounded-[6px] border border-black-clear-6-v2 bg-black-clear-2-v2 p-1.5 text-black-clear-85-v2 shadow-[0_2px_4px_0_rgba(0,0,0,0.1)] hover:bg-background-deck-leftbutton-v2'
          >
            <SideNavigationIcon width={16} height={16} />
          </button>
        ) : (
          <IconButton
            icon={isMobileDrawerOpen ? <ClosureIcon /> : <LeftFillIcon />}
            aria-label={sidebarShortcut ? `${sidebarLabel} (${sidebarShortcut})` : sidebarLabel}
            className={`${iconButtonClassName} ${iconButtonColorClassName}`}
            tooltip={
              <ShortcutTooltipContent label={sidebarLabel} shortcut={sidebarShortcut} />
            }
            onClick={handleToggleSidebar}
          />
        )}
        {showSearch ? (
          <WorkbenchSearchButton
            className={`${iconButtonClassName} ${iconButtonColorClassName}`}
          />
        ) : null}
      </div>
    </>
  );
});
