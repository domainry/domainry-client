import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  ClosureIcon,
  Collapse2Icon,
  DiffLrIcon,
  DiffUdIcon,
  Expand2Icon,
  OpenFileIcon,
  SearchIcon,
  SquareEnlargeIcon,
  SquareShrinkIcon,
} from '@verdent/design/icons';
import { IconButton, Tooltip } from '@verdent/design/v2';
import { debounce } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import { isMac } from '../../utils/platform';
import { appViewModel } from '../AppViewModel';
import type { EditorPanelPage } from './logEditorPanel';
import { logEditorPanelClick } from './logEditorPanel';
import './MonacoDiffViewer.css';
import { DiffPreferences } from './preferences';
import { DiffEntry } from './types';

interface ControlBarProps {
  diffEntryItems: DiffEntry[];
  isFullscreen: boolean;
  setIsFullscreen: (go: boolean) => void;
  preferences: DiffPreferences;
  updatePreference: <K extends keyof DiffPreferences>(key: K, value: DiffPreferences[K]) => void;
  setPreferencesLocal: (prefs: Partial<DiffPreferences>) => void;
  onOpenInEditor?: () => void;
  onCollapseAll?: () => void;
  onExpandAll?: () => void;
  expandedCount?: number;
  totalCount?: number;
  autoCollapseActive?: boolean;
  searchQuery?: string;
  setSearchQuery?: (query: string) => void;
  /** Loading progress 0-100, undefined means not loading */
  loadingProgress?: number;
  telemetryPage?: EditorPanelPage;
}

export const ControlBar = observer(function ControlBar({
  diffEntryItems,
  isFullscreen,
  setIsFullscreen,
  preferences,
  updatePreference,
  setPreferencesLocal,
  onOpenInEditor,
  onCollapseAll,
  onExpandAll,
  expandedCount,
  totalCount,
  autoCollapseActive: _autoCollapseActive,
  searchQuery: externalSearchQuery = '',
  setSearchQuery: externalSetSearchQuery,
  loadingProgress,
  telemetryPage,
}: ControlBarProps) {
  useLingui();
  const isLoadingContent = loadingProgress !== undefined && loadingProgress < 100;
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [localSearchQuery, setLocalSearchQuery] = useState(externalSearchQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  // 当外部 searchQuery 变化时同步到本地（如切换 tab 恢复状态）
  useEffect(() => {
    setLocalSearchQuery(externalSearchQuery);
    if (externalSearchQuery) {
      setIsSearchExpanded(true);
    }
  }, [externalSearchQuery]);

  const debouncedSearch = useMemo(
    () =>
      debounce((query: string) => {
        externalSetSearchQuery?.(query);
      }, 300),
    [externalSetSearchQuery],
  );

  const toggleFullscreen = () => {
    const newFullscreenState = !isFullscreen;
    setIsFullscreen(newFullscreenState);
  };

  useEffect(() => {
    const globalPrefs = appController.settings?.diff;
    if (globalPrefs) {
      setPreferencesLocal(globalPrefs);
    }
  }, [setPreferencesLocal]);

  useEffect(() => {
    if (isSearchExpanded) {
      inputRef.current?.focus();
    }
  }, [isSearchExpanded]);

  useEffect(() => {
    return () => {
      debouncedSearch.cancel();
    };
  }, [debouncedSearch]);

  // 批量控制显示条件：仅当传入总文件数时才渲染按钮组
  const hasBulkControls = typeof totalCount === 'number' && totalCount > 0;
  // 判断是否全部折叠（用于切换按钮状态）
  const isAllCollapsed = (expandedCount ?? 0) === 0;
  // 可折叠全部的条件：存在回调且当前有展开的文件
  const canCollapseAll = Boolean(onCollapseAll) && !isAllCollapsed;
  // 可展开的条件：存在回调且当前全部折叠
  const canExpandAll = Boolean(onExpandAll) && isAllCollapsed;

  const needsTrafficLightOffset = isFullscreen && isMac() && !appViewModel.isFullScreen;

  return (
    <div
      className={`control-bar-container relative flex items-center gap-4 w-full${needsTrafficLightOffset ? ' pt-7' : ''}`}
    >
      {/* Left side file count */}
      <div className='control-bar-left flex items-center min-w-0 flex-1 overflow-hidden'>
        {/* Loading progress ring */}
        {isLoadingContent && (
          <Tooltip content={t`Loading ${loadingProgress}%`} placement='bottom'>
            <div className='flex items-center mr-2'>
              <svg className='w-4 h-4 -rotate-90' viewBox='0 0 20 20'>
                {/* Background circle */}
                <circle
                  cx='10'
                  cy='10'
                  r='8'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='2'
                  className='text-clear-200'
                />
                {/* Progress circle */}
                <circle
                  cx='10'
                  cy='10'
                  r='8'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='2'
                  strokeLinecap='round'
                  className='text-clear-800 transition-all duration-300'
                  strokeDasharray={`${(loadingProgress ?? 0) * 0.502} 50.2`}
                />
              </svg>
            </div>
          </Tooltip>
        )}
        {diffEntryItems.length > 0 && (
          <div className='flex items-center gap-1.5 text-xs text-default-500 min-w-0 overflow-hidden flex-1'>
            <span className='truncate'>
              <Trans>{diffEntryItems.length} files changed</Trans>
            </span>
            {(() => {
              const totalStats = diffEntryItems.reduce(
                (acc, file) => {
                  return {
                    additions: acc.additions + (file.additions || 0),
                    deletions: acc.deletions + (file.deletions || 0),
                  };
                },
                { additions: 0, deletions: 0 },
              );

              return (
                <div className='flex items-center gap-1.5 flex-shrink-0'>
                  {totalStats.additions > 0 && (
                    <span className='font-jetbrains-mono text-base-text-green-v2'>
                      +{totalStats.additions}
                    </span>
                  )}
                  {totalStats.deletions > 0 && (
                    <span className='font-jetbrains-mono text-base-text-red-v2'>
                      -{totalStats.deletions}
                    </span>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Right side controls */}
      <div className='control-bar-right flex items-center gap-1 flex-shrink-0'>
        {hasBulkControls && (
          <>
            {/* Search box */}
            <div className='inline-flex items-center gap-1'>
              <IconButton
                icon={<SearchIcon />}
                size={32}
                isSelected={isSearchExpanded}
                tooltip={t`Search files`}
                onPress={() => {
                  if (telemetryPage) {
                    logEditorPanelClick({ page: telemetryPage, target: 'search_files' });
                  }
                  setIsSearchExpanded(true);
                }}
              />
              {isSearchExpanded && (
                <input
                  ref={inputRef}
                  type='text'
                  value={localSearchQuery}
                  onChange={e => {
                    const value = e.target.value;
                    setLocalSearchQuery(value);
                    debouncedSearch(value);
                  }}
                  onBlur={() => {
                    if (!localSearchQuery) {
                      setIsSearchExpanded(false);
                    }
                  }}
                  placeholder={t`Filter files…`}
                  className='h-8 w-40 max-w-[160px] rounded-[8px] border border-black-clear-10-v2 bg-transparent px-2 text-xs text-black-clear-85-v2 outline-none placeholder:text-black-clear-35-v2 focus:border-black-clear-25-v2'
                />
              )}
              {localSearchQuery && (
                <IconButton
                  icon={<ClosureIcon />}
                  size={32}
                  tooltip={t`Clear search`}
                  onPress={() => {
                    setLocalSearchQuery('');
                    debouncedSearch.cancel();
                    externalSetSearchQuery?.('');
                    setIsSearchExpanded(false);
                  }}
                />
              )}
            </div>
            {/* 折叠/展开切换按钮 */}
            <IconButton
              icon={isAllCollapsed ? <Expand2Icon /> : <Collapse2Icon />}
              size={32}
              tooltip={isAllCollapsed ? t`Expand all` : t`Collapse all`}
              isDisabled={isAllCollapsed ? !canExpandAll : !canCollapseAll}
              onPress={() => {
                if (telemetryPage) {
                  logEditorPanelClick({ page: telemetryPage, target: 'collapse_all' });
                }
                if (isAllCollapsed) {
                  if (canExpandAll) onExpandAll?.();
                } else if (canCollapseAll) {
                  onCollapseAll?.();
                }
              }}
            />
          </>
        )}
        {/* View mode segmented control: side-by-side | inline */}
        <div className='inline-flex items-center gap-1'>
          <IconButton
            icon={<DiffLrIcon />}
            size={32}
            isSelected={preferences.viewMode === 'side-by-side'}
            tooltip={t`Split view`}
            aria-pressed={preferences.viewMode === 'side-by-side'}
            onPress={() => {
              if (telemetryPage) {
                logEditorPanelClick({ page: telemetryPage, target: 'split_view' });
              }
              updatePreference('viewMode', 'side-by-side');
            }}
          />
          <IconButton
            icon={<DiffUdIcon />}
            size={32}
            isSelected={preferences.viewMode === 'inline'}
            tooltip={t`Unified view`}
            aria-pressed={preferences.viewMode === 'inline'}
            onPress={() => {
              if (telemetryPage) {
                logEditorPanelClick({ page: telemetryPage, target: 'unified_view' });
              }
              updatePreference('viewMode', 'inline');
            }}
          />
        </div>

        {onOpenInEditor && (
          <IconButton
            icon={<OpenFileIcon />}
            size={32}
            tooltip={t`Open in editor`}
            onPress={() => {
              if (telemetryPage) {
                logEditorPanelClick({ page: telemetryPage, target: 'open_in_editor' });
              }
              onOpenInEditor();
            }}
          />
        )}
        <IconButton
          icon={isFullscreen ? <SquareShrinkIcon /> : <SquareEnlargeIcon />}
          size={32}
          tooltip={isFullscreen ? t`Minimize` : t`Maximize`}
          onPress={() => {
            if (telemetryPage) {
              logEditorPanelClick({
                page: telemetryPage,
                target: isFullscreen ? 'minimize' : 'maximize',
              });
            }
            toggleFullscreen();
          }}
        />
      </div>
    </div>
  );
});
