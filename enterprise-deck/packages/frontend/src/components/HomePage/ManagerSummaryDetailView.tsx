import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { BackIcon, SearchIcon } from '@verdent/design/icons';
import { Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import { FixedSizeList, type ListChildComponentProps } from 'react-window';

const SIDE_PANEL_MIN_WIDTH_CLASS = 'min-w-[320px]';
const SUMMARY_DETAIL_ROW_HEIGHT = 32;
const SUMMARY_DETAIL_VIRTUALIZATION_THRESHOLD = 50;
const SUMMARY_DETAIL_CHROME_HEIGHT = 80;

export type SummaryItemStatus = 'running' | 'success' | 'fail' | 'history';
export type SummaryItemType = 'task' | 'reply' | 'project';

export type SummaryItem = {
  key: string;
  label: React.ReactNode;
  searchText?: string;
  icon?: React.ReactNode;
  rightElement?: React.ReactNode;
  trailingElement?: React.ReactNode;
  tooltip?: React.ReactNode;
  muted?: boolean;
  completed?: boolean;
  onClick?: () => void;
  time?: string;
  itemStatus?: SummaryItemStatus;
  itemType?: SummaryItemType;
  emptyState?: boolean;
};

export interface SummaryDetailItemSource {
  count: number;
  getItem: (index: number) => SummaryItem;
  getKey: (index: number) => string;
  getSearchText: (index: number) => string;
}

export const ManagerSummaryDetailView = observer(function ManagerSummaryDetailView({
  title,
  items,
  itemSource,
  onBack,
  onItemClick,
  onSearch,
  containerClass,
  compact,
  fixedHeight,
}: {
  title: React.ReactNode;
  items: SummaryItem[];
  itemSource?: SummaryDetailItemSource;
  onBack: () => void;
  onItemClick: (item: SummaryItem) => void;
  onSearch: () => void;
  containerClass?: string;
  compact?: boolean;
  fixedHeight?: number | null;
}) {
  useLingui();
  const [searchQuery, setSearchQuery] = useState('');
  const trimmedSearchQuery = searchQuery.trim();

  useEffect(() => {
    if (!trimmedSearchQuery) return;
    const timer = window.setTimeout(onSearch, 300);
    return () => window.clearTimeout(timer);
  }, [onSearch, trimmedSearchQuery]);

  const filteredItemIndexes = useMemo(() => {
    const query = trimmedSearchQuery.toLowerCase();
    const itemCount = itemSource?.count ?? items.length;
    const indexes = Array.from({ length: itemCount }, (_, index) => index);
    if (!query) return indexes;
    return indexes.filter(index => {
      if (itemSource) {
        return itemSource.getSearchText(index).toLowerCase().includes(query);
      }
      const item = items[index];
      if (item.muted) return true;
      if (item.searchText != null) return item.searchText.toLowerCase().includes(query);
      if (typeof item.label === 'string') return item.label.toLowerCase().includes(query);
      return true;
    });
  }, [itemSource, items, trimmedSearchQuery]);

  const rowData = useMemo<ManagerSummaryDetailRowData>(
    () => ({ indexes: filteredItemIndexes, itemSource, items, onItemClick }),
    [filteredItemIndexes, itemSource, items, onItemClick],
  );
  const virtualListHeight =
    fixedHeight != null
      ? Math.max(fixedHeight - SUMMARY_DETAIL_CHROME_HEIGHT, SUMMARY_DETAIL_ROW_HEIGHT)
      : null;

  return (
    <aside
      data-manager-summary-panel
      className={`${compact ? 'w-[320px] min-w-[320px]' : `w-[320px] ${SIDE_PANEL_MIN_WIDTH_CLASS}`} max-h-full flex flex-col overflow-hidden p-0 ${containerClass || ''}`}
      style={{
        WebkitAppRegion: 'no-drag',
        ...(fixedHeight != null ? { height: fixedHeight } : {}),
      } as React.CSSProperties}
    >
      <div className='flex items-center gap-2 px-[12px] pt-[12px] pb-[8px]'>
        <button
          type='button'
          onClick={onBack}
          className='flex size-6 items-center justify-center rounded-[4px] text-black-clear-45-v2 hover:bg-black-clear-6-v2 hover:text-black-clear-85-v2 transition-colors cursor-pointer'
        >
          <BackIcon size={14} />
        </button>
        <span className='text-[13px] leading-5 text-black-clear-85-v2'>{title}</span>
      </div>

      <div className='px-[12px] pb-[8px]'>
        <div className='flex h-[28px] items-center gap-[8px] rounded-[4px] border border-black-clear-6-v2 px-[6px] py-[4px] transition-colors focus-within:border-black-clear-15-v2'>
          <SearchIcon size={14} className='text-black-clear-25-v2 shrink-0' />
          <input
            type='text'
            className='min-w-0 flex-1 bg-transparent text-[13px] leading-[20px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-25-v2'
            placeholder={t`Search`}
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
          />
        </div>
      </div>

      <div className='flex min-h-0 flex-1 flex-col px-[12px] pb-[6px]'>
        {filteredItemIndexes.length >= SUMMARY_DETAIL_VIRTUALIZATION_THRESHOLD &&
        virtualListHeight != null ? (
          <FixedSizeList<ManagerSummaryDetailRowData>
            height={virtualListHeight}
            width='100%'
            itemCount={filteredItemIndexes.length}
            itemSize={SUMMARY_DETAIL_ROW_HEIGHT}
            itemData={rowData}
            itemKey={(index, data) => getManagerSummaryDetailItemKey(data, index)}
            overscanCount={8}
            style={{ overflowX: 'hidden' }}
          >
            {ManagerSummaryDetailVirtualRow}
          </FixedSizeList>
        ) : (
          <div className='flex min-h-0 flex-1 flex-col overflow-y-auto'>
            {filteredItemIndexes.map(index => {
              const item = getManagerSummaryDetailItem(rowData, index);
              return (
                <ManagerSummaryDetailRow
                  key={getManagerSummaryDetailItemKey(rowData, index)}
                  item={item}
                  onClick={onItemClick}
                />
              );
            })}
          </div>
        )}
        {searchQuery && filteredItemIndexes.length === 0 && (
          <div className='text-[13px] text-black-clear-35-v2 text-center py-4'>
            <Trans>No results</Trans>
          </div>
        )}
      </div>
    </aside>
  );
});

interface ManagerSummaryDetailRowData {
  indexes: number[];
  itemSource?: SummaryDetailItemSource;
  items: SummaryItem[];
  onItemClick: (item: SummaryItem) => void;
}

const ManagerSummaryDetailVirtualRow = observer(function ManagerSummaryDetailVirtualRow({
  index,
  style,
  data,
}: ListChildComponentProps<ManagerSummaryDetailRowData>) {
  const item = getManagerSummaryDetailItem(data, index);
  return (
    <div style={style}>
      <ManagerSummaryDetailRow item={item} onClick={data.onItemClick} />
    </div>
  );
});

function getManagerSummaryDetailItem(data: ManagerSummaryDetailRowData, rowIndex: number) {
  const itemIndex = data.indexes[rowIndex];
  return data.itemSource ? data.itemSource.getItem(itemIndex) : data.items[itemIndex];
}

function getManagerSummaryDetailItemKey(data: ManagerSummaryDetailRowData, rowIndex: number) {
  const itemIndex = data.indexes[rowIndex];
  return data.itemSource
    ? data.itemSource.getKey(itemIndex)
    : data.items[itemIndex]?.key ?? itemIndex;
}

function ManagerSummaryDetailRow({
  item,
  onClick,
}: {
  item: SummaryItem;
  onClick: (item: SummaryItem) => void;
}) {
  const rowButton = (
    <button
      type='button'
      disabled={!item.onClick}
      className='group/summary-row flex min-h-[32px] w-full shrink-0 items-center gap-[8px] rounded-[4px] p-[6px] text-left text-[13px] leading-[20px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 disabled:cursor-default'
      onClick={() => onClick(item)}
    >
      <span className='flex size-[14px] shrink-0 items-center justify-center'>{item.icon}</span>
      <span
        className={`min-w-0 ${item.rightElement ? 'shrink truncate' : 'flex-1 truncate'} ${item.muted ? 'text-black-clear-35-v2' : ''} ${
          item.completed ? 'text-black-clear-45-v2 line-through' : ''
        }`}
      >
        {item.label}
      </span>
      {item.rightElement}
      {item.trailingElement ? (
        <span className='ml-auto flex shrink-0 items-center'>{item.trailingElement}</span>
      ) : (
        item.time && (
          <span className='ml-auto hidden shrink-0 text-[12px] leading-[18px] text-black-clear-35-v2 group-hover/summary-row:inline'>
            {item.time}
          </span>
        )
      )}
    </button>
  );

  return item.tooltip ? (
    <Tooltip content={item.tooltip} placement='top' delay={300} triggerClassName='flex w-full'>
      {rowButton}
    </Tooltip>
  ) : (
    rowButton
  );
}
