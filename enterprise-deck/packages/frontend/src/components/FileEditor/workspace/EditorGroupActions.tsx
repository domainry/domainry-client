/**
 * EditorGroupActions - 新架构的编辑器操作组件
 *
 * 为 EditorGroup 架构设计,提供完整的标签操作功能
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design';
import {
  ClosureIcon,
  MoreIcon,
  MultipleFilesIcon,
} from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import React, { useState } from 'react';
import type { SessionLayoutModel } from '../../../models/SessionLayoutModel';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { motionVariants } from '../../../utils/motionVariants';
import { type EditorPanelPage, logEditorPanelClick } from '../../MonacoDiffViewer/logEditorPanel';
import type { ToolbarAction } from './EditorToolbarContext';
import { getHtmlPreviewSource, getMarkdownPreviewSource } from './fileViewMode';

interface EditorGroupActionsProps {
  editorGroup: EditorGroup;
  layoutModel?: SessionLayoutModel;
  telemetryPage?: EditorPanelPage;
  onSaveAll?: () => void;
  onCloseAll?: () => Promise<boolean>;
  onClose?: () => void;
  fileViewMode?: 'preview' | 'source';
  onFileViewModeChange?: (mode: 'preview' | 'source') => void;
  toolbarActions: ToolbarAction[];
  fileTreeVisible?: boolean;
  onToggleFileTree?: () => void;
}

export const EditorGroupActions = observer((props: EditorGroupActionsProps) => {
  useLingui();
  const {
    editorGroup,
    layoutModel,
    telemetryPage,
    onSaveAll,
    onCloseAll,
    onClose,
    fileViewMode,
    onFileViewModeChange,
    toolbarActions,
    fileTreeVisible,
    onToggleFileTree,
  } = props;
  const [isOpen, setIsOpen] = useState(false);

  const tabs = editorGroup.tabs;
  const activeIndex = tabs.findIndex(tab => tab.input === editorGroup.activeInput);
  const activeTab = activeIndex >= 0 ? tabs[activeIndex] : null;

  const supportsPreviewSourceSwitch = activeTab
    ? getMarkdownPreviewSource(activeTab.input) !== null ||
      getHtmlPreviewSource(activeTab.input) !== null
    : false;

  // 检查是否有脏标签 (未保存的文件)
  // 移除 useMemo：让 MobX 自动追踪 isDirty 变化
  const hasDirtyTabs = tabs.some(tab => tab.input.isDirty);

  // 获取所有已保存的标签数量
  // 移除 useMemo：让 MobX 自动追踪 isDirty 变化
  const cleanTabsCount = tabs.filter(tab => !tab.input.isDirty).length;

  const handleCloseOthers = () => {
    if (activeIndex >= 0) {
      if (telemetryPage) logEditorPanelClick({ page: telemetryPage, target: 'close_other_tab' });
      editorGroup.closeOtherEditors(activeIndex);
      setIsOpen(false);
    }
  };

  const handleCloseAll = async () => {
    if (telemetryPage) logEditorPanelClick({ page: telemetryPage, target: 'close_all' });
    if (onCloseAll) {
      await onCloseAll();
    } else {
      editorGroup.closeAllEditors();
    }
    setIsOpen(false);
  };

  const handleCloseSaved = () => {
    if (telemetryPage) logEditorPanelClick({ page: telemetryPage, target: 'close_saved' });
    // 从后往前关闭，避免索引变化问题
    for (let i = tabs.length - 1; i >= 0; i--) {
      if (!tabs[i].input.isDirty) {
        editorGroup.closeEditor(i, true);
      }
    }
    setIsOpen(false);
  };

  const handleSaveAll = () => {
    if (onSaveAll) {
      if (telemetryPage) logEditorPanelClick({ page: telemetryPage, target: 'save_all' });
      onSaveAll();
      setIsOpen(false);
    }
  };

  const renderMenuItems = () => {
    if (activeIndex < 0) {
      return (
        <div className='text-clear-500 text-xs px-3 py-2'>
          <Trans>No active tab</Trans>
        </div>
      );
    }

    return (
      <>
        {/* Save actions */}
        {onSaveAll && (
          <button
            className={`popover-dropdown-item ${!hasDirtyTabs ? 'opacity-50 cursor-not-allowed' : ''}`}
            disabled={!hasDirtyTabs}
            onClick={handleSaveAll}
          >
            <Trans>Save all</Trans>
          </button>
        )}
        <button
          className={`popover-dropdown-item ${tabs.length <= 1 ? 'opacity-50 cursor-not-allowed' : ''}`}
          disabled={tabs.length <= 1}
          onClick={handleCloseOthers}
        >
          <Trans>Close other tabs</Trans>
        </button>
        <button
          className={`popover-dropdown-item ${tabs.length === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
          disabled={tabs.length === 0}
          onClick={handleCloseAll}
        >
          <Trans>Close all</Trans>
        </button>
        <button
          className={`popover-dropdown-item ${cleanTabsCount === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
          disabled={cleanTabsCount === 0}
          onClick={handleCloseSaved}
        >
          <Trans>Close saved</Trans>
        </button>
      </>
    );
  };

  return (
    <div className='flex items-center gap-1'>
      {/* Render dynamic toolbar actions (sorted by priority) */}
      {toolbarActions
        .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100))
        .map(action => (
          <React.Fragment key={action.id}>{action.render()}</React.Fragment>
        ))}

      {supportsPreviewSourceSwitch && fileViewMode && onFileViewModeChange && (
        <button
          aria-label={fileViewMode === 'preview' ? t`View source` : t`View preview`}
          className='flex h-7 items-center rounded-md px-2 text-xs font-medium text-black-clear-45-v2 transition-colors hover:bg-black-clear-4-v2 hover:text-black-clear-65-v2'
          onClick={() =>
            onFileViewModeChange(fileViewMode === 'preview' ? 'source' : 'preview')
          }
          type='button'
        >
          {fileViewMode === 'preview' ? <Trans>View source</Trans> : <Trans>View preview</Trans>}
        </button>
      )}

      {/* Focus Mode button */}
      {/* {layoutModel && (
        <Tooltip
          content={layoutModel.focusMode ? t`Exit Focus Mode` : t`Focus Mode`}
          closeDelay={0}
          placement='top'
        >
          <button
            className='p-1 rounded hover:bg-clear-100 hover:text-clear-900 text-clear-65'
            onClick={() => layoutModel.toggleFocusMode()}
            title={layoutModel.focusMode ? t`Exit Focus Mode` : t`Focus Mode`}
          >
            {layoutModel.focusMode ? (
              <SquareShrinkIcon size={14} />
            ) : (
              <SquareEnlargeIcon size={14} />
            )}
          </button>
        </Tooltip>
      )} */}

      {/* Menu button */}
      <Popover
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        triggerScaleOnOpen={false}
        motionProps={{
          variants: motionVariants.springScale,
        }}
      >
        <PopoverTrigger>
          <IconButton
            aria-label={t`More Actions`}
            className='text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2'
            icon={<MoreIcon />}
            size={28}
            title={t`More Actions`}
          />
        </PopoverTrigger>
        <PopoverContent className='popover-dropdown' aria-label={t`Editor Actions`}>
          {renderMenuItems()}
        </PopoverContent>
      </Popover>

      {/* Close button */}
      {onClose && (
        <IconButton
          className='text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2'
          icon={<ClosureIcon />}
          size={28}
          tooltip={t`Close`}
          placement='top'
          onClick={e => {
            e.stopPropagation();
            handleCloseAll();
          }}
        />
      )}

      {/* Toggle file tree button */}
      {onToggleFileTree && !fileTreeVisible && (
        <>
          <div className='w-px h-3 bg-clear-200 mx-1' />
          <IconButton
            className='text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2'
            icon={<MultipleFilesIcon />}
            size={28}
            tooltip={t`Show explorer`}
            placement='top'
            onClick={onToggleFileTree}
          />
        </>
      )}
    </div>
  );
});

EditorGroupActions.displayName = 'EditorGroupActions';
