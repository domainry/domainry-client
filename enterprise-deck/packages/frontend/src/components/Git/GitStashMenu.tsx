import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  cn,
  ModalContent,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from '@verdent/design';
import { Archive } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import type { ComponentType } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GitModel } from '../../models/GitModel';
import { ElectronModal } from '../ElectronModal';

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);
  const diffWeek = Math.floor(diffDay / 7);
  const diffMonth = Math.floor(diffDay / 30);

  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin} min`;
  if (diffHour < 24) return `${diffHour} hr`;
  if (diffDay < 7) return `${diffDay} days`;
  if (diffWeek < 5) return `${diffWeek} wks`;
  return `${diffMonth} months`;
}

type StashListMode = null | 'apply' | 'pop' | 'drop';
type StashType = null | 'stash' | 'stash-untracked' | 'stash-staged';

interface IconProps {
  size?: number | string;
  className?: string;
}

export interface GitStashMenuProps {
  model: GitModel;
  icon?: ComponentType<IconProps>;
}

interface MenuItemProps {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}

const MenuItem = ({ label, disabled, danger, onClick }: MenuItemProps) => (
  <button
    className={cn(
      'popover-dropdown-item',
      disabled && 'opacity-40 cursor-not-allowed',
      danger && 'text-danger',
    )}
    disabled={disabled}
    onClick={() => {
      if (!disabled) onClick();
    }}
  >
    {label}
  </button>
);

const MenuDivider = () => <div className='h-px bg-black-clear-6-v2 w-full my-1 shrink-0' />;

export const GitStashMenu = observer((props: GitStashMenuProps) => {
  useLingui();
  const { model, icon: IconComponent = Archive } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [listMode, setListMode] = useState<StashListMode>(null);
  const [stashType, setStashType] = useState<StashType>(null);
  const [stashMessage, setStashMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      model.loadStashList();
    }
  }, [isOpen, model]);

  useEffect(() => {
    if (listMode) {
      model.loadStashList();
      setSearchQuery('');
      setTimeout(() => searchRef.current?.focus(), 100);
    }
  }, [listMode, model]);

  useEffect(() => {
    if (stashType && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [stashType]);

  const close = useCallback(() => setIsOpen(false), []);

  const handleStashConfirm = useCallback(() => {
    const msg = stashMessage.trim() || undefined;
    switch (stashType) {
      case 'stash':
        model.stash(msg);
        break;
      case 'stash-untracked':
        model.stashIncludeUntracked(msg);
        break;
      case 'stash-staged':
        model.stashStaged(msg);
        break;
    }
    setStashType(null);
    setStashMessage('');
  }, [model, stashType, stashMessage]);

  const handlePickStash = useCallback(
    (index: number) => {
      switch (listMode) {
        case 'apply':
          model.stashApply(index);
          break;
        case 'pop':
          model.stashPop(index);
          break;
        case 'drop':
          model.stashDrop(index);
          break;
      }
      setListMode(null);
    },
    [model, listMode],
  );

  const hasStash = model.stashEntries.length > 0;
  const hasChanges = model.hasChanges;

  const filteredEntries = useMemo(() => {
    if (!searchQuery.trim()) return model.stashEntries;
    const q = searchQuery.toLowerCase();
    return model.stashEntries.filter(
      entry => entry.message.toLowerCase().includes(q) || `#${entry.index}`.includes(q),
    );
  }, [model.stashEntries, searchQuery]);

  const stashTypeTitle: Record<string, string> = {
    stash: t`Stash`,
    'stash-untracked': t`Stash (Include Untracked)`,
    'stash-staged': t`Stash Staged`,
  };

  return (
    <>
      <Popover isOpen={isOpen} onOpenChange={setIsOpen} placement='bottom-start'>
        <PopoverTrigger>
          <div>
            <Tooltip content={t`Stash`} closeDelay={0}>
              <button
                className={cn(
                  'rounded hover:bg-clear-100 text-clear-700 w-5 h-5 flex items-center justify-center',
                  model.isStashing && 'opacity-50 pointer-events-none',
                )}
                disabled={model.isStashing}
              >
                <IconComponent size={14} />
              </button>
            </Tooltip>
          </div>
        </PopoverTrigger>
        <PopoverContent className='popover-dropdown min-w-[220px] p-[6px]'>
          <MenuItem
            label={t`Stash`}
            disabled={!hasChanges}
            onClick={() => {
              close();
              setStashType('stash');
              setStashMessage('');
            }}
          />
          <MenuItem
            label={t`Stash (Include Untracked)`}
            disabled={!hasChanges}
            onClick={() => {
              close();
              setStashType('stash-untracked');
              setStashMessage('');
            }}
          />
          <MenuItem
            label={t`Stash Staged`}
            disabled={model.staged.length === 0}
            onClick={() => {
              close();
              setStashType('stash-staged');
              setStashMessage('');
            }}
          />
          <MenuDivider />
          <MenuItem
            label={t`Apply latest stash`}
            disabled={!hasStash}
            onClick={() => {
              close();
              if (model.stashEntries.length > 0) model.stashApply(0);
            }}
          />
          <MenuItem
            label={t`Apply Stash…`}
            disabled={!hasStash}
            onClick={() => {
              close();
              setListMode('apply');
            }}
          />
          <MenuDivider />
          <MenuItem
            label={t`Pop Latest Stash`}
            disabled={!hasStash}
            onClick={() => {
              close();
              if (model.stashEntries.length > 0) model.stashPop(0);
            }}
          />
          <MenuItem
            label={t`Pop Stash…`}
            disabled={!hasStash}
            onClick={() => {
              close();
              setListMode('pop');
            }}
          />
          <MenuDivider />
          <MenuItem
            label={t`Drop Stash…`}
            disabled={!hasStash}
            onClick={() => {
              close();
              setListMode('drop');
            }}
          />
          <MenuItem
            label={t`Drop All Stashes…`}
            disabled={!hasStash}
            danger
            onClick={() => {
              close();
              model.stashDropAll();
            }}
          />
        </PopoverContent>
      </Popover>

      <ElectronModal
        isOpen={stashType !== null}
        onClose={() => {
          setStashType(null);
          setStashMessage('');
        }}
        size='sm'
      >
        <ModalContent>
          <div className='p-4'>
            <h3 className='text-sm font-medium mb-3'>{stashType && stashTypeTitle[stashType]}</h3>
            <input
              ref={inputRef}
              type='text'
              className='w-full px-3 py-2 text-sm border border-black-clear-6-v2 rounded-[6px] outline-none focus:border-primary bg-transparent'
              placeholder={t`Stash message (optional)`}
              value={stashMessage}
              onChange={e => setStashMessage(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleStashConfirm();
                if (e.key === 'Escape') {
                  setStashType(null);
                  setStashMessage('');
                }
              }}
            />
            <div className='flex justify-end gap-2 mt-3'>
              <button
                className='px-3 py-1.5 text-xs rounded-[4px] hover:bg-black-clear-4-v2 text-black-clear-60-v2'
                onClick={() => {
                  setStashType(null);
                  setStashMessage('');
                }}
              >
                <Trans>Cancel</Trans>
              </button>
              <button
                className='px-3 py-1.5 text-xs rounded-[4px] bg-primary text-white hover:opacity-90'
                onClick={handleStashConfirm}
              >
                <Trans>Stash</Trans>
              </button>
            </div>
          </div>
        </ModalContent>
      </ElectronModal>

      <ElectronModal isOpen={listMode !== null} onClose={() => setListMode(null)} size='2xl'>
        <ModalContent>
          <div className='flex flex-col'>
            <div className='p-2 border-b border-black-clear-6-v2'>
              <input
                ref={searchRef}
                type='text'
                className='w-full px-3 py-1.5 text-sm bg-transparent outline-none placeholder:text-black-clear-40-v2'
                placeholder={
                  listMode === 'apply'
                    ? t`Pick a stash to apply`
                    : listMode === 'pop'
                      ? t`Pick a stash to pop`
                      : t`Pick a stash to drop`
                }
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    setListMode(null);
                  }
                }}
              />
            </div>
            <div className='max-h-[350px] overflow-y-auto'>
              {filteredEntries.length === 0 ? (
                <p className='text-xs text-black-clear-40-v2 py-4 text-center'>
                  <Trans>No stash entries</Trans>
                </p>
              ) : (
                filteredEntries.map(entry => (
                  <button
                    key={entry.index}
                    className='w-full flex items-baseline gap-1.5 px-3 py-[6px] text-left hover:bg-primary hover:text-white transition-colors text-sm'
                    onClick={() => handlePickStash(entry.index)}
                  >
                    <span className='font-semibold shrink-0'>#{entry.index}:</span>
                    <span className='font-semibold truncate'>{entry.message}</span>
                    <span className='text-[11px] opacity-60 shrink-0 ml-auto whitespace-nowrap'>
                      {formatRelativeTime(entry.date)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </ModalContent>
      </ElectronModal>
    </>
  );
});
