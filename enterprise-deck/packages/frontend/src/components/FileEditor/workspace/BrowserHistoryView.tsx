import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ClosureIcon, DeleteIcon, HistoryIcon, SearchIcon } from '@verdent/design/icons';
import { Button, IconButton, Input } from '@verdent/design/v2';
import { memo, useMemo, useState } from 'react';

import type { BrowserHistoryEntry } from '../../../services/editor/BrowserEditorStore';
import { BrowserFavicon } from './BrowserFavicon';

interface BrowserHistoryViewProps {
  entries: BrowserHistoryEntry[];
  onOpen: (url: string) => void;
  onRemove: (url: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export const BrowserHistoryView = memo(function BrowserHistoryView({
  entries,
  onOpen,
  onRemove,
  onClear,
  onClose,
}: BrowserHistoryViewProps) {
  useLingui();
  const [query, setQuery] = useState('');
  const filteredEntries = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return entries;
    return entries.filter(
      entry =>
        entry.title.toLowerCase().includes(normalized) ||
        entry.url.toLowerCase().includes(normalized),
    );
  }, [entries, query]);

  return (
    <div className='flex h-full min-h-0 flex-col bg-background-manager-background-v2'>
      {/* Header: title on the left, close on the right */}
      <div className='flex h-11 shrink-0 items-center justify-between pl-4 pr-2'>
        <h1 className='text-[14px] font-semibold text-black-clear-85-v2'>
          <Trans>Browsing history</Trans>
        </h1>
        <IconButton
          aria-label={t`Close`}
          className='text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2'
          icon={<ClosureIcon />}
          size={28}
          tooltip={t`Close`}
          placement='top-end'
          onPress={onClose}
        />
      </div>

      {/* Search (hidden when there is no history at all) */}
      {entries.length > 0 && (
        <div className='shrink-0 px-3 pb-3'>
          <Input
            size={32}
            value={query}
            isClearable
            placeholder={t`Search browsing history`}
            aria-label={t`Search browsing history`}
            classNames={{
              inputWrapper:
                '!bg-transparent hover:!bg-transparent data-[hover=true]:!bg-transparent data-[focus=true]:!bg-transparent',
              clearButton:
                '!opacity-0 pointer-events-none group-data-[has-value=true]:pointer-events-auto group-data-[has-value=true]:!opacity-25 group-data-[has-value=true]:hover:!opacity-45 group-data-[has-value=true]:data-[hover=true]:!opacity-45',
            }}
            startContent={<SearchIcon size={16} className='shrink-0 text-black-clear-45-v2' />}
            onValueChange={setQuery}
            onClear={() => setQuery('')}
          />
        </div>
      )}

      {/* Entry list */}
      <div className='min-h-0 flex-1 overflow-y-auto px-2 pb-2'>
        {filteredEntries.length === 0 ? (
          <div className='flex h-full flex-col items-center text-black-clear-45-v2'>
            {/* Spacers place the empty state at 40% of the available height. */}
            <div className='flex-[2]' />
            <div className='flex flex-col items-center gap-2'>
              {query.trim() ? (
                <>
                  <SearchIcon size={24} />
                  <span className='text-[14px]'>
                    <Trans>No search results</Trans>
                  </span>
                </>
              ) : (
                <>
                  <HistoryIcon size={24} />
                  <span className='text-[14px]'>
                    <Trans>No browsing history</Trans>
                  </span>
                </>
              )}
            </div>
            <div className='flex-[3]' />
          </div>
        ) : (
          filteredEntries.map(entry => (
            <div
              key={entry.url}
              className='group flex items-center gap-2 rounded-[8px] px-2 py-[6px] transition-colors hover:bg-background-deck-leftbutton-v2'
            >
              <BrowserFavicon src={entry.favicon} />
              <button
                type='button'
                onClick={() => onOpen(entry.url)}
                className='flex min-w-0 flex-1 flex-col text-left'
              >
                <span className='truncate text-[14px] leading-[22px] text-black-clear-85-v2'>
                  {entry.title || entry.url}
                </span>
                <span className='truncate text-[12px] leading-[18px] text-black-clear-45-v2'>
                  {entry.url}
                </span>
              </button>
              <div className='flex shrink-0 items-center gap-1'>
                <span className='text-[12px] text-black-clear-45-v2'>
                  {new Date(entry.visitedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <IconButton
                  aria-label={t`Delete this browsing record`}
                  tooltip={t`Delete this browsing record`}
                  placement='top-end'
                  size={28}
                  icon={<DeleteIcon size={14} />}
                  className='hidden shrink-0 text-black-clear-45-v2 data-[hover=true]:bg-black-clear-6-v2 data-[hover=true]:text-black-clear-85-v2 group-hover:flex'
                  onPress={() => onRemove(entry.url)}
                />
              </div>
            </div>
          ))
        )}
      </div>

      {/* Sticky footer: clear all (hidden when there is nothing to clear) */}
      {filteredEntries.length > 0 && (
        <div className='shrink-0 border-t-[0.5px] border-black-clear-10-v2 p-3'>
          <Button variant='secondary' size={32} className='w-full' onPress={onClear}>
            <Trans>Clear all</Trans>
          </Button>
        </div>
      )}
    </div>
  );
});
