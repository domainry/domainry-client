import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useLingui } from '@lingui/react';
import { IconButton } from '@verdent/design';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import { GitBranchInfo } from '@verdent/shared';
import fuzzysort from 'fuzzysort';
import { CheckIcon, CloudIcon, GitBranchIcon, PlusIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDistanceToNow } from '../../utils/timestampUtils';
import { renderHighlightedText } from '../renderHighlightText';
import { SearchSelector } from '../Selector';
import { SelectorItem } from '../Selector/SelectorItem';
import { TextEllipsis } from '../TextEllipsis';

interface BranchSearchItem {
  id: string;
  branch: GitBranchInfo;
  disabled?: boolean;
  disableTips?: string;
  searchHighlights?: [number, number][];
}

type FetchStatus = 'initial' | 'loading' | 'success' | 'error';

type PanelMode =
  | { type: 'list' }
  | { type: 'create'; fromBranch?: string }
  | { type: 'selectBase' };

export interface BranchSelectPanelProps {
  branches: GitBranchInfo[];
  currentBranch: GitBranchInfo | undefined;
  onSelect: (branch: GitBranchInfo) => void;
  onClose?: () => void;
  onFetch?: () => Promise<void>;
  enableFetch?: boolean;
  onCreateBranch?: (branchName: string, startPoint?: string) => Promise<void>;
  getDisableTips?: (branch: GitBranchInfo) => string | undefined;
  className?: string;
  viewportWidth: number;
  viewportHeight: number;
}

export const BranchSelectPanel = observer((props: BranchSelectPanelProps) => {
  useLingui();
  const {
    branches,
    currentBranch,
    onSelect,
    onClose,
    onFetch,
    enableFetch,
    onCreateBranch,
    getDisableTips,
    className,
    viewportWidth,
    viewportHeight,
  } = props;
  const [query, setQuery] = useState('');
  const [fetchStatus, setFetchStatus] = useState<FetchStatus>('initial');
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mode, setMode] = useState<PanelMode>({ type: 'list' });
  const [newBranchName, setNewBranchName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (mode.type === 'create') {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [mode]);

  const handleFetch = async () => {
    if (fetchStatus !== 'initial' || !onFetch) return;
    setFetchStatus('loading');
    try {
      await onFetch();
      setFetchStatus('success');
    } catch {
      setFetchStatus('error');
    }
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => setFetchStatus('initial'), 3000);
  };

  const getFetchIcon = () => {
    switch (fetchStatus) {
      case 'loading':
        return <RefreshCwIcon className='w-3.5 h-3.5 animate-spin' />;
      case 'success':
        return <CheckIcon className='w-3.5 h-3.5 text-success-500' />;
      case 'error':
        return <XIcon className='w-3.5 h-3.5 text-danger-500' />;
      default:
        return <RefreshCwIcon className='w-3.5 h-3.5' />;
    }
  };

  const branchItems: BranchSearchItem[] = useMemo(
    () =>
      branches
        .filter(branch => !getDisableTips?.(branch))
        .map(branch => ({
          id: branch.name,
          branch,
          disabled: false,
          disableTips: '',
        })),
    [branches, getDisableTips],
  );

  const filteredItems = useMemo(() => {
    if (!query.trim()) {
      return branchItems.map(item => ({
        ...item,
        searchHighlights: [],
      }));
    }

    const results = fuzzysort.go(query, branchItems, {
      key: item => item.branch.name,
      threshold: -10000,
    });

    return results.map(result => ({
      ...result.obj,
      searchHighlights: result.indexes
        ? result.indexes.map(index => [index, index + 1] as [number, number])
        : [],
    }));
  }, [query, branchItems]);

  const handleQuery = (q: string) => {
    setQuery(q);
  };

  const handleCreateBranch = async () => {
    if (!onCreateBranch || !newBranchName.trim() || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const startPoint = mode.type === 'create' ? mode.fromBranch : undefined;
      await onCreateBranch(newBranchName.trim(), startPoint);
      setMode({ type: 'list' });
      setNewBranchName('');
      onClose?.();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  if (mode.type === 'selectBase') {
    return (
      <div style={{ width: viewportWidth }}>
        <SearchSelector
          selectedKey={undefined}
          searchPlaceholder={t`Select base branch`}
          items={filteredItems}
          query={query}
          onQuery={handleQuery}
          loadingMessage={t`Loading branches…`}
          emptyMessage={t`No branches`}
          virtualize={{ itemHeight: 52, viewportHeight, viewportWidth }}
          renderItem={(item, active, selected) => (
            <SelectorItem active={active} selected={selected}>
              <div className='flex items-center gap-1'>
                {item.branch.refType === 'remote' ? (
                  <CloudIcon className='w-3.5 h-3.5 flex-none text-black-clear-85-v2' />
                ) : (
                  <GitBranchIcon className='w-3.5 h-3.5 flex-none text-black-clear-85-v2' />
                )}
                <TextEllipsis placement='right' className='flex-grow-0 flex-shrink font-medium'>
                  {renderHighlightedText(item.branch.name, item.searchHighlights)}
                </TextEllipsis>
              </div>
            </SelectorItem>
          )}
          classNames={{
            container: className ? `${className} !w-full` : '!w-full',
            listbox: '!pt-1 !pb-2',
          }}
          onSelect={item => {
            setQuery('');
            setMode({ type: 'create', fromBranch: item.branch.name });
          }}
          onClose={() => {
            setMode({ type: 'list' });
            setQuery('');
          }}
        />
      </div>
    );
  }

  if (mode.type === 'create') {
    const fromLabel = mode.fromBranch || currentBranch?.name || 'HEAD';
    return (
      <div style={{ width: viewportWidth }} className='popover flex flex-col gap-3'>
        <div className='px-2 pt-2'>
          <div className='bg-black-clear-4-v2 border border-black-clear-6-v2 rounded-[4px] p-[6px] flex items-center gap-2'>
            <GitBranchIcon className='w-3.5 h-3.5 text-black-clear-45-v2 flex-none' />
            <input
              ref={inputRef}
              value={newBranchName}
              autoFocus
              className='bare-input text-black-clear-85-v2 text-[12px] leading-[18px] placeholder:text-[12px] placeholder:text-black-clear-25-v2 flex-1'
              onChange={e => {
                setNewBranchName(e.target.value);
                setCreateError(null);
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  handleCreateBranch();
                } else if (e.key === 'Escape') {
                  setMode({ type: 'list' });
                  setNewBranchName('');
                  setCreateError(null);
                }
              }}
              placeholder={t`Enter new branch name`}
            />
          </div>
        </div>
        <div className='px-3 text-[11px] text-default-500'>
          <Trans>Branch from</Trans>:{' '}
          <span className='font-medium text-default-foreground'>{fromLabel}</span>
        </div>
        {createError && (
          <div className='px-3 text-[11px] text-danger-500 truncate'>{createError}</div>
        )}
        <div className='px-2 pb-2'>
          <button
            type='button'
            disabled={!newBranchName.trim() || creating}
            className='w-full px-3 py-1.5 text-[12px] font-medium rounded bg-primary text-white disabled:opacity-40 disabled:cursor-not-allowed'
            onClick={handleCreateBranch}
          >
            {creating ? <Trans>Creating…</Trans> : <Trans>Create branch</Trans>}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: viewportWidth }}>
      <SearchSelector
        selectedKey={currentBranch?.name}
        searchPlaceholder={t`Search branches`}
        items={filteredItems}
        query={query}
        onQuery={handleQuery}
        loadingMessage={t`Loading branches…`}
        emptyMessage={t`No branches`}
        virtualize={{ itemHeight: 52, viewportHeight, viewportWidth }}
        inputEndContent={
          enableFetch && (
            <IconButton
              icon={getFetchIcon()}
              tooltip={fetchStatus === 'initial' ? t`Fetch` : undefined}
              size={24}
              onPress={handleFetch}
            />
          )
        }
        renderHeader={
          onCreateBranch
            ? () => (
                <div className='px-2 pt-2 flex flex-col gap-0.5'>
                  <button
                    type='button'
                    className='flex items-center gap-2 px-2 py-1.5 rounded text-[12px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 w-full text-left'
                    onClick={() => {
                      setQuery('');
                      setMode({ type: 'create' });
                    }}
                  >
                    <PlusIcon className='w-3.5 h-3.5 flex-none' />
                    <Trans>Create new branch…</Trans>
                  </button>
                  <button
                    type='button'
                    className='flex items-center gap-2 px-2 py-1.5 rounded text-[12px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 w-full text-left'
                    onClick={() => {
                      setQuery('');
                      setMode({ type: 'selectBase' });
                    }}
                  >
                    <PlusIcon className='w-3.5 h-3.5 flex-none' />
                    <Trans>Create new branch from…</Trans>
                  </button>
                </div>
              )
            : undefined
        }
        renderItem={(item, active, selected) => {
          const branchContent = (
            <div className='flex flex-col gap-0.5'>
              <div className='flex items-center gap-1'>
                {item.branch.refType === 'remote' ? (
                  <CloudIcon className='w-3.5 h-3.5 flex-none text-black-clear-85-v2' />
                ) : (
                  <GitBranchIcon className='w-3.5 h-3.5 flex-none text-black-clear-85-v2' />
                )}
                <TextEllipsis placement='right' className='flex-grow-0 flex-shrink font-medium'>
                  {renderHighlightedText(item.branch.name, item.searchHighlights)}
                </TextEllipsis>
                {item.branch.lastCommitDate && (
                  <span className='text-[11px] leading-[16px] text-black-clear-35-v2 flex-grow flex-shrink-0'>
                    {formatDistanceToNow(item.branch.lastCommitDate)}
                  </span>
                )}
              </div>
              {(item.branch.lastCommitAuthor || item.branch.lastCommitMessage) && (
                <div className='text-[11px] leading-[16px] text-black-clear-35-v2 truncate pl-[18px]'>
                  {item.branch.lastCommitAuthor && <span>{item.branch.lastCommitAuthor}</span>}
                  {item.branch.lastCommitAuthor && item.branch.lastCommitMessage && (
                    <span> · </span>
                  )}
                  {item.branch.lastCommitMessage && <span>{item.branch.lastCommitMessage}</span>}
                </div>
              )}
            </div>
          );

          if (item.disableTips) {
            return (
              <Popover placement='right' offset={12} triggerScaleOnOpen={false} showArrow={false}>
                <PopoverTrigger>
                  <div>
                    <SelectorItem active={active} selected={selected} disabled>
                      {branchContent}
                    </SelectorItem>
                  </div>
                </PopoverTrigger>
                <PopoverContent className='popover-dropdown'>
                  <span>{item.disableTips}</span>
                </PopoverContent>
              </Popover>
            );
          }

          return (
            <SelectorItem active={active} selected={selected}>
              {branchContent}
            </SelectorItem>
          );
        }}
        classNames={{
          container: className ? `${className} !w-full` : '!w-full',
          listbox: '!pt-1 !pb-2',
        }}
        onSelect={item => onSelect(item.branch)}
        onClose={onClose}
      />
    </div>
  );
});
