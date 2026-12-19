import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Editor } from '@tiptap/core';
import { CodeReviewIcon } from '@verdent/design/icons';
import { cn, Tooltip } from '@verdent/design/v2';
import { SubagentSearchResult } from '@verdent/main/types';
import { BUILTIN_SUBAGENT_NAMES } from '@verdent/shared/constants';
import React, { useCallback, useEffect, useState } from 'react';
import { ipcService } from '../../../services/IPCService';

export interface ReviewButtonProps {
  /** TipTap editor instance */
  editor: Editor;
  /** Tooltip placement, defaults to 'top' */
  tooltipPlacement?: 'top' | 'bottom';
}

/**
 * One-click button to insert the built-in Reviewer subagent as @mention.
 * Equivalent to typing @Reviewer in the editor.
 *
 * The button fetches real subagent data on mount so that the inserted
 * mention attrs are identical to those produced by the normal @-mention flow.
 * If the Reviewer subagent is not available, the button is hidden.
 */
export const ReviewButton: React.FC<ReviewButtonProps> = ({ editor, tooltipPlacement = 'top' }) => {
  useLingui();

  const [reviewSubagent, setReviewSubagent] = useState<SubagentSearchResult | null>(null);

  useEffect(() => {
    ipcService.subagents
      .findByName(BUILTIN_SUBAGENT_NAMES.REVIEWER)
      .then(result => {
        setReviewSubagent(result ?? null);
      })
      .catch(() => {
        setReviewSubagent(null);
      });
  }, []);

  const handleClick = useCallback(() => {
    if (!editor || !reviewSubagent) return;

    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'mention',
          attrs: {
            type: 'subagent',
            title: reviewSubagent.name,
            text: reviewSubagent.name,
            color: reviewSubagent.color,
            description: reviewSubagent.description,
          },
        },
        {
          type: 'text',
          text: ' ',
        },
      ])
      .run();
  }, [editor, reviewSubagent]);

  // Hide the button when Review subagent is not available
  if (!reviewSubagent) return null;

  return (
    <button
      type='button'
      aria-label={t`Review`}
      className='outline-none ring-0'
      onClick={handleClick}
    >
      <Tooltip
        content={t`Review code for errors, edge cases, and risks, with suggested fixes.`}
        placement={tooltipPlacement === 'top' ? 'top-start' : 'bottom-start'}
      >
        <div
          className={cn(
            'flex items-center gap-[2px] px-[3px] py-[3px] rounded-[4px] border border-black-clear-6-v2',
            'text-black-clear-65-v2',
          )}
        >
          <CodeReviewIcon className='w-3 h-3' />
          <span className='text-[12px] leading-[12px] font-normal'>{t`Code Review`}</span>
        </div>
      </Tooltip>
    </button>
  );
};
