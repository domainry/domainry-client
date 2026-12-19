/**
 * EditorGroupTabItem - Individual tab item in the tab bar
 */

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ClosureIcon } from '@verdent/design/icons';
import clsx from 'clsx';
import { AlertCircle } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import type React from 'react';
import { GitWarnIcon } from '../../../generated/icons';
import {
  type EditorInput,
  FileEditorInput,
} from '../../../services/editor';
import { ConflictParser } from '../../../services/editor/conflict';
import { TextEllipsis } from '../../TextEllipsis';
import { EditorTabIcon } from './EditorTabIcon';

export interface EditorGroupTabItemProps {
  id: string;
  index: number;
  input: EditorInput;
  isActive: boolean;
  isPinned: boolean;
  isDirty: boolean;
  onSelect: () => void;
  onClose: () => void;
  onContextMenu?: (e: React.MouseEvent, input: EditorInput, index: number) => void;
  isDragOverlay?: boolean;
}

export const EditorGroupTabItem = observer((props: EditorGroupTabItemProps) => {
  useLingui();
  const {
    id,
    index,
    input,
    isActive,
    isPinned,
    isDirty,
    onSelect,
    onClose,
    onContextMenu,
    isDragOverlay = false,
  } = props;

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: isDragOverlay,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClose();
  };

  const handleMiddleClick = (e: React.MouseEvent) => {
    if (e.button === 1) {
      e.preventDefault();
      onClose();
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onContextMenu?.(e, input, index);
  };

  // 获取文件路径用于图标显示
  const filePath = 'filePath' in input ? (input as unknown as { filePath: string }).filePath : input.getName();

  // 判断文件是否有未解决的冲突
  const hasConflicts =
    input instanceof FileEditorInput &&
    input.model?.content &&
    !input.model?.isUnavailable &&
    ConflictParser.hasConflicts(input.model.content);

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-editor-tab-id={id}
      title={filePath}
      className={clsx(
        'group relative flex h-8 flex-none cursor-pointer select-none items-center rounded-[8px]',
        isActive
          ? 'bg-black-clear-4-v2 text-black-clear-85-v2'
          : 'text-black-clear-65-v2 hover:bg-black-clear-4-v2',
        isDragging && 'opacity-50',
        isDragOverlay && 'shadow-lg bg-default-100',
      )}
      onClick={onSelect}
      onMouseDown={handleMiddleClick}
      onContextMenu={handleContextMenu}
      {...attributes}
      {...listeners}
    >
      <div className='flex h-8 min-w-0 items-center gap-[4px] px-2 py-[3px]'>
        <span className='flex size-4 shrink-0 items-center justify-center transition-opacity group-hover:opacity-0'>
          <EditorTabIcon input={input} filePath={filePath} size={16} />
        </span>

        {/* Tab 名称 - 冲突文件显示红色 */}
        <TextEllipsis
          className='max-w-[160px] text-[14px] font-normal leading-[22px]'
          tooltipClassName='!max-w-[min(480px,calc(100vw-24px))] break-all'
        >
          {input.getName()}
        </TextEllipsis>

        {/* 警告图标 - 文件不可用 */}
        {input instanceof FileEditorInput && input.model?.isUnavailable && (
          <AlertCircle size={16} className='flex-shrink-0 text-danger' />
        )}

        {/* 警告图标 - 文件有冲突 */}
        {hasConflicts && (
          <span title={t`Has merge conflicts`}>
            <GitWarnIcon size={16} className='flex-shrink-0 text-[#E84639]' />
          </span>
        )}

        {/* Pin 指示器 */}
        {isPinned && (
          <div className='flex-shrink-0 text-xs text-default-400' title={t`Pinned`}>
            📌
          </div>
        )}

        {isDirty && (
          <span
            className='size-2 shrink-0 rounded-full bg-black-clear-65-v2'
            aria-label={t`Unsaved changes`}
          />
        )}
      </div>

      <button
        type='button'
        aria-label={t`Close tab`}
        data-editor-tab-close={id}
        onClick={handleClose}
        className='pointer-events-none absolute left-2 flex size-3.5 items-center justify-center rounded text-black-clear-45-v2 opacity-0 transition-opacity hover:bg-black-clear-6-v2 hover:text-black-clear-65-v2 group-hover:pointer-events-auto group-hover:opacity-100'
      >
        <ClosureIcon size={12} />
      </button>
    </div>
  );
});

EditorGroupTabItem.displayName = 'EditorGroupTabItem';
