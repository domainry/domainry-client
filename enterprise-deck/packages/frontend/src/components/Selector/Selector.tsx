import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { OverlayScroll } from '@verdent/design';
import { HintiLineIcon } from '@verdent/design/icons';
import { useMemoizedFn } from 'ahooks';
import clsx from 'clsx';
import { OverlayScrollbarsComponentRef } from 'overlayscrollbars-react';
import React, {
  forwardRef,
  RefAttributes,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FixedSizeList as List, ListChildComponentProps } from 'react-window';

export interface BaseSelectorItem {
  id?: string | number;
  key?: string | number;
  disabled?: boolean;
}

export interface SelectorRef {
  onKeyDown: (event: { event: KeyboardEvent | React.KeyboardEvent }) => boolean;
  setIndex: (index: number) => void;
}

export interface VirtualizeOptions {
  itemHeight: number;
  viewportHeight: number;
  viewportWidth: number;
}

export interface SelectorProps<Item extends BaseSelectorItem> {
  items: Item[];
  renderItem: (item: Item, active: boolean, selected: boolean) => React.ReactNode;
  onSelect: (item: Item) => void;
  selectedKey?: string | number;
  ariaLabel?: string;
  isLoading?: boolean;
  loadingDelay?: number;
  loadingMessage?: React.ReactNode;
  renderHeader?: () => React.ReactNode;
  renderFooter?: () => React.ReactNode;
  onClose?: () => void;
  emptyMessage?: React.ReactNode;
  virtualize?: false | VirtualizeOptions;
  classNames?: {
    container?: string;
    contentWrapper?: string;
    listbox?: string;
    emptyState?: string;
  };
  itemWrapperClassName?: string;
}

interface VirtualRowData<Item extends BaseSelectorItem> {
  items: Item[];
  activeIndex: number;
  selectedKey?: string | number;
}

const SelectorComponent = <Item extends BaseSelectorItem>(
  {
    items,
    onSelect,
    renderItem,
    selectedKey,
    classNames,
    ariaLabel,
    isLoading = false,
    loadingDelay = 300,
    loadingMessage,
    renderHeader,
    renderFooter,
    onClose,
    emptyMessage,
    virtualize = false,
    itemWrapperClassName = 'mx-[6px]',
  }: SelectorProps<Item>,
  ref: React.Ref<SelectorRef>,
) => {
  useLingui();
  const defaultAriaLabel = t`Suggestions`;
  const defaultLoadingMessage = t`Loading…`;
  const defaultEmptyMessage = t`No items`;
  const [activeIndex, setActiveIndex] = useState(() => {
    const selectedIndex = items.findIndex(item => (item.id ?? item.key) === selectedKey);
    if (selectedIndex >= 0 && !items[selectedIndex]?.disabled) {
      return selectedIndex;
    }
    const firstEnabledIndex = items.findIndex(item => !item.disabled);
    return firstEnabledIndex >= 0 ? firstEnabledIndex : 0;
  });
  const [debouncedLoading, setDebouncedLoading] = useState(false);
  const scrollerRef = useRef<OverlayScrollbarsComponentRef<'div'>>(null);
  // 键盘操作时锁定鼠标切换，避免滚动时选项被切换
  const keyboardControlingRef = useRef(true);
  const virtualListRef = useRef<List>(null);

  const scope = useMemo(() => `selector-${Math.random().toString(36).slice(2, 9)}-`, []);
  const getItemId = useMemoizedFn((item: Item) => `${scope}${item.id ?? item.key}`);

  useEffect(() => {
    if (isLoading) {
      const timer = setTimeout(() => {
        setDebouncedLoading(true);
      }, loadingDelay);
      return () => clearTimeout(timer);
    } else {
      setDebouncedLoading(false);
    }
  }, [isLoading, loadingDelay]);

  // Auto-scroll to selected item
  useEffect(() => {
    if (activeIndex < 0 || activeIndex >= items.length) return;
    if (!keyboardControlingRef.current) return;

    if (virtualize) {
      virtualListRef.current?.scrollToItem(activeIndex, 'smart');
      return;
    }

    const item = items[activeIndex];
    if (!item) return;
    const selectedItem = document.getElementById(getItemId(item));
    if (!selectedItem) return;
    const container = scrollerRef.current?.getElement();

    if (selectedItem && container) {
      const itemRect = selectedItem.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();

      if (itemRect.top < containerRect.top || itemRect.bottom > containerRect.bottom) {
        selectedItem.scrollIntoView({
          behavior: 'instant',
          block: 'nearest',
        });
      }
    }
  }, [activeIndex, items, getItemId, virtualize]);

  const selectItem = (index: number) => {
    const item = items[index];
    if (item && !item.disabled) onSelect(item);
  };

  const findNextEnabledIndex = (startIndex: number, direction: 'up' | 'down'): number => {
    const step = direction === 'down' ? 1 : -1;
    let currentIndex = startIndex;
    let attempts = 0;

    while (attempts < items.length) {
      currentIndex = (currentIndex + step + items.length) % items.length;
      if (!items[currentIndex]?.disabled) {
        return currentIndex;
      }
      attempts++;
    }

    return startIndex;
  };

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (isLoading) return false;
      if (event.key === 'ArrowUp') {
        keyboardControlingRef.current = true;
        const nextIndex = findNextEnabledIndex(activeIndex, 'up');
        setActiveIndex(nextIndex);
        event.preventDefault();
        return true;
      }
      if (event.key === 'ArrowDown') {
        keyboardControlingRef.current = true;
        const nextIndex = findNextEnabledIndex(activeIndex, 'down');
        setActiveIndex(nextIndex);
        event.preventDefault();
        return true;
      }
      if (event.key === 'Enter') {
        keyboardControlingRef.current = false;
        selectItem(activeIndex);
        event.preventDefault();
        return true;
      }
      if (event.key === 'Escape') {
        keyboardControlingRef.current = false;
        event.preventDefault();
        onClose?.();
        return false;
      }
      keyboardControlingRef.current = true;
      return false;
    },
    setIndex: (index: number) => {
      setActiveIndex(index);
    },
  }));

  const handleItemClick = (item: Item) => {
    if (isLoading || item.disabled) return;
    onSelect(item);
  };

  const renderItemWrapper = (item: Item, index: number) => {
    const itemKey = item.id ?? item.key;
    return (
      <div
        key={itemKey}
        className={itemWrapperClassName}
        role='option'
        onClick={() => handleItemClick(item)}
        onMouseEnter={() => {
          if (!keyboardControlingRef.current && !item.disabled) {
            setActiveIndex(index);
          }
        }}
        onMouseLeave={() => {
          if (!keyboardControlingRef.current) {
            setActiveIndex(-1);
          }
        }}
        onMouseMove={() => {
          if (!keyboardControlingRef.current) return;
          keyboardControlingRef.current = false;
          if (item.disabled) return;
          setActiveIndex(index);
        }}
      >
        <div id={getItemId(item)}>
          {renderItem(item, index === activeIndex, itemKey === selectedKey)}
        </div>
      </div>
    );
  };

  const VirtualRow = ({ index, style, data }: ListChildComponentProps<VirtualRowData<Item>>) => {
    const item = data.items[index];
    return <div style={style}>{renderItemWrapper(item, index)}</div>;
  };

  const virtualRowData: VirtualRowData<Item> = useMemo(
    () => ({
      items,
      activeIndex,
      selectedKey,
    }),
    [items, activeIndex, selectedKey],
  );

  const renderContent = () => {
    if (debouncedLoading) {
      return (
        <div
          className='flex items-center justify-center flex-1 h-full px-1'
          style={virtualize ? { width: virtualize.viewportWidth } : undefined}
        >
          {typeof (loadingMessage ?? defaultLoadingMessage) === 'string' ? (
            <span className='text-xs text-black-clear-45-v2'>
              {loadingMessage ?? defaultLoadingMessage}
            </span>
          ) : (
            (loadingMessage ?? defaultLoadingMessage)
          )}
        </div>
      );
    }

    if (items.length === 0) {
      const message = emptyMessage ?? defaultEmptyMessage;
      if (!message) return null;
      return (
        <div
          className={clsx(
            'flex items-center gap-[4px] text-black-clear-45-v2 text-[12px] border border-transparent',
            itemWrapperClassName,
            classNames?.emptyState,
          )}
          style={virtualize ? { width: virtualize.viewportWidth } : undefined}
        >
          <div className='flex-none w-[12px] h-[12px] flex items-center justify-center'>
            <HintiLineIcon size={12} />
          </div>
          <span>{message}</span>
        </div>
      );
    }

    if (virtualize) {
      const contentHeight = items.length * virtualize.itemHeight;
      const listHeight = Math.min(contentHeight, virtualize.viewportHeight);
      return (
        <List<VirtualRowData<Item>>
          ref={virtualListRef}
          height={listHeight}
          itemCount={items.length}
          itemSize={virtualize.itemHeight}
          width={virtualize.viewportWidth}
          overscanCount={3}
          itemData={virtualRowData}
        >
          {VirtualRow}
        </List>
      );
    }

    return (
      <div role='listbox' aria-label={ariaLabel ?? defaultAriaLabel} className='flex-1'>
        <div className='flex flex-col gap-0.5'>
          {items.map((item, index) => renderItemWrapper(item, index))}
        </div>
      </div>
    );
  };

  const header = renderHeader?.();
  const footer = renderFooter?.();
  if (virtualize) {
    return (
      <div className={clsx('popover w-fit', classNames?.container)}>
        {header && <div>{header}</div>}
        <div
          role='listbox'
          aria-label={ariaLabel ?? defaultAriaLabel}
          className={clsx('py-1', classNames?.listbox)}
        >
          {renderContent()}
        </div>
        {footer && <div>{footer}</div>}
      </div>
    );
  }

  const content = renderContent();

  return (
    <div className={clsx('popover flex flex-col', classNames?.container)}>
      {header && <div className='flex-none'>{header}</div>}
      {content && (
        <OverlayScroll
          options={{ overflow: { y: 'scroll', x: 'hidden' } }}
          className={clsx('flex-auto py-1 max-h-[300px]', classNames?.contentWrapper)}
          mode='thin'
          ref={scrollerRef}
        >
          {content}
        </OverlayScroll>
      )}
      {footer && <div className='flex-none'>{footer}</div>}
    </div>
  );
};

const SelectorWithRef = forwardRef(SelectorComponent);

// 通过类型断言还原范型约束
export const Selector = SelectorWithRef as <Item extends BaseSelectorItem>(
  props: SelectorProps<Item> & RefAttributes<SelectorRef>,
) => React.ReactElement | null;
