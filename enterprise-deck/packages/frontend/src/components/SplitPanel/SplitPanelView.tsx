import { cn } from '@verdent/design';
import { observer } from 'mobx-react-lite';
import { Fragment, type ReactNode, useCallback, useEffect, useRef } from 'react';

import { viewportStore } from '../../utils/viewport';
import type { SplitPanel } from './SplitPanel';

// ---------------------------------------------------------------------------
// SplitPanelView — observer 直读 panel 的 mobx 状态，零手动同步
//   - mode === 'split': 经典像素布局，sash 可拖拽（原行为）
//   - mode === 'stack': 单列堆叠 + 抽屉覆盖（响应式窄屏使用）
// ---------------------------------------------------------------------------

type SplitPanelViewProps<K extends string> = {
  panel: SplitPanel<K>;
  children: (key: K) => ReactNode;
  className?: string;
  /** Stack 模式下抽屉宽度，默认 280px。 */
  drawerWidth?: number;
  /** Optional per-pane style override for split mode. */
  getPaneStyle?: (key: K) => React.CSSProperties | undefined;
  /** Optional stable DOM boundary for panes that share rendering ownership. */
  paneGroup?: {
    keys: readonly K[];
    render: (children: ReactNode) => ReactNode;
  };
};

const SplitPanelView = observer(function SplitPanelView<K extends string>({
  panel,
  children,
  className,
  drawerWidth = 280,
  getPaneStyle,
  paneGroup,
}: SplitPanelViewProps<K>) {
  const containerRef = useRef<HTMLDivElement>(null);

  // ResizeObserver → panel.layout(width). The container remains mounted when
  // split/stack mode changes, so pane children keep their React identity.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ro = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) panel.layout(width);
    });
    ro.observe(el);

    const rect = el.getBoundingClientRect();
    if (rect.width > 0) panel.layout(rect.width);

    return () => {
      ro.disconnect();
      if (panel.dragging) {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        panel.dragEnd();
      }
    };
  }, [panel]);

  const isStack = panel.mode === 'stack';
  const isMobile = viewportStore.isMobile;
  const activeStackPane = panel.activeStackPane;
  const drawerOpen = panel.drawerOpen;
  const layoutByKey = new Map(panel.cachedLayout.map(layout => [layout.key, layout]));
  const transition =
    panel.animating && !panel.dragging
      ? 'var(--split-panel-layout-transition, left 200ms cubic-bezier(0.4, 0, 0.2, 1), width 200ms cubic-bezier(0.4, 0, 0.2, 1))'
      : 'none';

  useEffect(() => {
    if (!isStack || !drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isStack, drawerOpen]);

  // Sash pointer handler (split mode only)
  const handlePointerDown = useCallback(
    (sashIndex: number, e: React.PointerEvent) => {
      e.preventDefault();
      const target = e.currentTarget as HTMLElement;
      target.setPointerCapture(e.pointerId);

      panel.dragStart(sashIndex);

      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      let lastX = e.clientX;

      const onMove = (ev: PointerEvent) => {
        const delta = ev.clientX - lastX;
        lastX = ev.clientX;
        if (delta !== 0) panel.dragMove(delta);
      };

      const cleanup = () => {
        try {
          target.releasePointerCapture(e.pointerId);
        } catch (_) {
          // ignore if pointer capture already released
        }
        target.removeEventListener('pointermove', onMove);
        target.removeEventListener('pointerup', onUp);
        target.removeEventListener('pointercancel', onUp);
        document.removeEventListener('pointerup', onDocUp);
        document.removeEventListener('pointercancel', onDocUp);

        document.body.style.cursor = '';
        document.body.style.userSelect = '';

        panel.dragEnd();
      };

      const onUp = () => cleanup();

      // Fallback: reset cursor if pointer is released outside the capture target
      const onDocUp = () => cleanup();

      target.addEventListener('pointermove', onMove);
      target.addEventListener('pointerup', onUp);
      target.addEventListener('pointercancel', onUp);
      document.addEventListener('pointerup', onDocUp);
      document.addEventListener('pointercancel', onDocUp);
    },
    [panel],
  );

  const paneViews = panel.panes.map(pane => {
    const key = pane.key as K;
    const layout = layoutByKey.get(key);
    const isActiveStackPane = key === activeStackPane;
    const isOpenDrawer = isStack && pane.stackOverlay && drawerOpen && pane.visible;
    const splitStyle: React.CSSProperties = {
      position: 'absolute',
      left: layout?.left ?? 0,
      top: 0,
      width: layout?.width ?? 0,
      height: '100%',
      overflow: 'hidden',
      transition,
      pointerEvents: (layout?.width ?? 0) < 1 ? 'none' : undefined,
      ...getPaneStyle?.(key),
    };
    const stackStyle: React.CSSProperties = pane.stackOverlay
      ? {
          position: isMobile ? 'fixed' : 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          right: isMobile ? 0 : undefined,
          width: isMobile ? '100dvw' : drawerWidth,
          maxWidth: isMobile ? undefined : '88vw',
          height: '100%',
          visibility: pane.visible ? 'visible' : 'hidden',
          pointerEvents: isOpenDrawer ? 'auto' : 'none',
          transform: isOpenDrawer ? 'translateX(0)' : 'translateX(-100%)',
        }
      : {
          position: 'absolute',
          inset: 0,
          visibility: isActiveStackPane ? 'visible' : 'hidden',
          pointerEvents: isActiveStackPane ? 'auto' : 'none',
        };

    return {
      key,
      node: (
        <Fragment key={String(key)}>
          {isStack && pane.stackOverlay && (
            <div
              aria-hidden={!isOpenDrawer}
              onClick={() => panel.closeDrawer()}
              className={cn(
                isMobile ? 'fixed inset-0' : 'absolute inset-0',
                'z-20 bg-black/40 backdrop-blur-[1px] transition-opacity duration-200',
                isOpenDrawer ? 'opacity-100' : 'pointer-events-none opacity-0',
                isMobile && 'bg-transparent backdrop-blur-0',
              )}
            />
          )}
          <div
            data-pane-key={String(key)}
            role={isStack && pane.stackOverlay ? 'dialog' : undefined}
            aria-modal={isStack && pane.stackOverlay ? true : undefined}
            aria-hidden={
              isStack
                ? pane.stackOverlay
                  ? !isOpenDrawer
                  : !isActiveStackPane
                : undefined
            }
            style={isStack ? stackStyle : splitStyle}
            className={cn(
              isStack && pane.stackOverlay &&
                'z-30 overflow-hidden transition-transform duration-200 ease-out',
              isStack && pane.stackOverlay &&
                (isMobile
                  ? 'bg-background-deck-overlay-modal-v2'
                  : 'bg-background-deck-nav-background-v2'),
              isOpenDrawer && !isMobile && 'shadow-2xl',
            )}
          >
            {children(key)}
          </div>
        </Fragment>
      ),
    };
  });
  const groupedPaneKeys = new Set(paneGroup?.keys);

  return (
    <div
      data-role='split-panel'
      data-mode={panel.mode}
      ref={containerRef}
      className={cn('relative h-full w-full overflow-hidden', className)}
    >
      {paneViews.filter(({ key }) => !groupedPaneKeys.has(key)).map(({ node }) => node)}
      {paneGroup?.render(
        paneViews.filter(({ key }) => groupedPaneKeys.has(key)).map(({ node }) => node),
      )}

      {!isStack && panel.sashes.map(sash => (
        <div
          key={`sash-${sash.index}`}
          style={{
            left: sash.left - 2,
            position: 'absolute',
            top: 0,
            height: '100%',
            transition,
          }}
          className={cn(
            'w-1 z-10 cursor-col-resize',
            'before:absolute before:inset-y-0 before:-inset-x-1 before:content-[""]',
            'hover:bg-white/[0.08] transition-colors duration-100',
            panel.dragSashIndex === sash.index && 'bg-white/[0.08]',
          )}
          onPointerDown={event => handlePointerDown(sash.index, event)}
        />
      ))}
    </div>
  );
}) as <K extends string>(props: SplitPanelViewProps<K>) => ReactNode;

export type { SplitPanelViewProps };
export { SplitPanelView };
