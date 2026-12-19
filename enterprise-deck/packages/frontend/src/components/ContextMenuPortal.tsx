import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MenuDivider,
  MenuItem as PopoverMenuItem,
} from '@/components/common/PopoverMenu';
import {
  contextMenuService,
  type ContextMenuItem,
} from '@/services/contextMenuService';

function getMenuStyle(x: number, y: number): React.CSSProperties {
  const width = 120;
  const heightPadding = 16;
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - heightPadding - 8);

  return {
    left: Math.min(Math.max(8, x), maxX),
    top: Math.min(Math.max(8, y), maxY),
  };
}

function MenuItem({ item }: { item: ContextMenuItem }) {
  if (item.action.startsWith('__separator__')) {
    return <MenuDivider />;
  }

  const className =
    item.enabled === false
      ? '!text-black-clear-30-v2'
      : item.danger
        ? '!text-red-500 hover:!bg-red-500/10'
        : undefined;

  return (
    <PopoverMenuItem
      className={className}
      disabled={item.enabled === false}
      label={item.label}
      onClick={() => contextMenuService.select(item.enabled === false ? null : item.action)}
    />
  );
}

export const ContextMenuPortal = function ContextMenuPortal() {
  const [, setVersion] = useState(0);

  useEffect(() => {
    return contextMenuService.subscribe(() => {
      setVersion(value => value + 1);
    });
  }, []);

  const request = contextMenuService.getRequest();

  useEffect(() => {
    if (!request) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        contextMenuService.select(null);
        return;
      }

      const menu = document.getElementById('context-menu-portal');
      if (menu && !menu.contains(target)) {
        contextMenuService.select(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        contextMenuService.select(null);
      }
    };

    // Defer mousedown/contextmenu listener registration so the triggering
    // event finishes propagating before we start listening.  Otherwise the
    // same right-click that opens the menu immediately closes it.
    // Escape uses capture phase so it fires before Modal's handler.
    const frame = requestAnimationFrame(() => {
      window.addEventListener('mousedown', handlePointerDown);
      window.addEventListener('contextmenu', handlePointerDown);
    });
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('contextmenu', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [request]);

  const style = useMemo(() => {
    if (!request) {
      return undefined;
    }
    return getMenuStyle(request.x, request.y);
  }, [request]);

  if (!request || !style) {
    return null;
  }

  return createPortal(
    <div
      className='fixed inset-0 z-[100003]'
      onClick={e => e.stopPropagation()}
    >
      <div
        className='popover-dropdown absolute !w-[120px] !min-w-[120px]'
        id='context-menu-portal'
        style={style}
      >
        {request.items.map((item, index) => (
          <MenuItem item={item} key={`${item.action}-${index}`} />
        ))}
      </div>
    </div>,
    request.container ?? document.body,
  );
};
