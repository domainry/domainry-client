import { Ctx } from '@milkdown/ctx';
import { editorViewCtx } from '@milkdown/kit/core';
import { useLingui } from '@lingui/react';
import { CopyAIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import React from 'react';

import { insertToChatCtx } from '@plugins/toolbar/ctx';

import styles from './index.module.less';

interface ToolBarProps {
  ctx: Ctx;
  isShow: boolean;
  onHide?: () => void;
}

const ToolBar: React.FC<ToolBarProps> = ({ ctx, isShow, onHide }) => {
  const { i18n } = useLingui();

  const getSelectionInfo = () => {
    const view = ctx.get(editorViewCtx);
    const { state } = view;
    const { from, to } = state.selection;
    const selectedText = state.doc.textBetween(from, to, '\n');

    let lineCount = 0;
    let startLine = 1;
    let endLine = 1;
    state.doc.descendants((node, pos) => {
      if (node.isBlock) {
        lineCount++;
        if (pos <= from) startLine = lineCount;
        if (pos <= to) endLine = lineCount;
      }
      return true;
    });

    return {
      startPos: from,
      endPos: to,
      startLine,
      endLine,
      selectContent: selectedText,
    };
  };

  const handleAddToChat = () => {
    const { onInsertToChat } = ctx.get(insertToChatCtx.key);
    onInsertToChat?.(getSelectionInfo());
    onHide?.();
  };

  const handleInsertToNewTask = () => {
    const { onInsertToNewTask } = ctx.get(insertToChatCtx.key);
    onInsertToNewTask?.(getSelectionInfo());
    onHide?.();
  };

  const handleCopy = () => {
    const selectionInfo = getSelectionInfo();
    if (selectionInfo.selectContent) {
      navigator.clipboard.writeText(selectionInfo.selectContent);
    }
    onHide?.();
  };

  if (!isShow) return null;

  return (
    <div className={styles['toolbar-container']}>
      <button type='button' className={styles['text-btn']} onClick={handleAddToChat}>
        {i18n._('Add to Chat')}
      </button>

      <div className={styles['divider']} />

      <button type='button' className={styles['text-btn']} onClick={handleInsertToNewTask}>
        {i18n._('Add to New Task')}
      </button>

      <div className={styles['divider']} />

      <IconButton icon={<CopyAIcon />} size='sm' onPress={handleCopy} />
    </div>
  );
};

export default ToolBar;
