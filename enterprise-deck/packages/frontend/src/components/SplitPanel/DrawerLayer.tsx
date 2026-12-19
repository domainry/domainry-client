import { cn } from '@verdent/design';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';

import { viewportStore } from '../../utils/viewport';

// ---------------------------------------------------------------------------
// DrawerLayer — stack 模式下 `stackOverlay` 面板的抽屉外壳
//   - tablet / 中等屏：受 `width` 控制 + maxWidth 88vw 留缝
//   - mobile：铺满整屏（100vw），由抽屉内部自行渲染 close 按钮
// ---------------------------------------------------------------------------

type DrawerLayerProps = {
  open: boolean;
  width: number;
  side?: 'left' | 'right';
  onClose: () => void;
  children: ReactNode;
};

export const DrawerLayer = observer(function DrawerLayer({
  open,
  width,
  side = 'left',
  onClose,
  children,
}: DrawerLayerProps) {
  const isMobile = viewportStore.isMobile;
  const closedTransform = side === 'left' ? 'translateX(-100%)' : 'translateX(100%)';
  return (
    <>
      <div
        aria-hidden={!open}
        onClick={onClose}
        className={cn(
          isMobile ? 'fixed inset-0' : 'absolute inset-0',
          'z-20 bg-black/40 backdrop-blur-[1px]',
          'transition-opacity duration-200',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
          // Mobile 抽屉铺满，遮罩不可见也无意义，但保留 pointer 以便 swipe-close 等手势
          isMobile && 'bg-transparent backdrop-blur-0',
        )}
      />
      <aside
        role='dialog'
        aria-modal='true'
        aria-hidden={!open}
        style={
          isMobile
            ? { width: '100dvw', transform: open ? 'translateX(0)' : closedTransform }
            : { width, maxWidth: '88vw', transform: open ? 'translateX(0)' : closedTransform }
        }
        className={cn(
          isMobile ? 'fixed inset-y-0 left-0 right-0' : 'absolute inset-y-0',
          !isMobile && (side === 'left' ? 'left-0' : 'right-0'),
          'z-30 h-full',
          // Mobile 抽屉铺满整屏，背景对齐 Figma 「background/deck-overlay-modal」白色面板；
          // tablet stack 抽屉仍走原 nav 背景，保持桌面端一致观感。
          isMobile ? 'bg-background-deck-overlay-modal-v2' : 'bg-background-deck-nav-background-v2',
          // 阴影仅在打开时挂上。关闭态抽屉只是 translateX(-100%) 平移出去，
          // 阴影会顺着右侧边缘漏到 viewport 左边缘，看起来像一条残留竖线。
          // Mobile 即便打开也不需要阴影（抽屉铺满整屏，无层级缝隙）。
          open && !isMobile && 'shadow-2xl',
          'transition-transform duration-200 ease-out',
        )}
      >
        {children}
      </aside>
    </>
  );
});
