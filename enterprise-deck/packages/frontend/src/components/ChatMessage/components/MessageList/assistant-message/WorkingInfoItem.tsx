import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { HintiLineIcon } from '@verdent/design/icons';
import type { AgentWorkingTreeWorkingInfoMessage } from '@verdent/shared';
import React, { useEffect, useState } from 'react';

import { ByokApiErrorCard } from '../../error/ByokApiErrorCard';
import { isByokApiError } from '../../error/byokErrorUtils';

interface WorkingInfoItemProps {
  message: AgentWorkingTreeWorkingInfoMessage;
  isLatest?: boolean;
  onRetry?: () => void;
}

export const WorkingInfoItem: React.FC<WorkingInfoItemProps> = React.memo(
  ({ message, isLatest = true, onRetry }) => {
    useLingui();
    const { info, startTimestamp } = message;
    const [elapsed, setElapsed] = useState(0);

    useEffect(() => {
      if (
        !['compact_start', 'retry_by_err', 'retry_by_network', 'retrying'].includes(info.type) ||
        !startTimestamp
      )
        return;

      const updateElapsed = () => {
        setElapsed(Math.floor((Date.now() - startTimestamp) / 1000));
      };
      updateElapsed();

      // Only keep ticking if this is the latest message of its type
      if (!isLatest) return;

      const timer = setInterval(updateElapsed, 1000);
      return () => clearInterval(timer);
    }, [info.type, startTimestamp, isLatest]);

    const getDisplayText = () => {
      const elapsedSuffix = startTimestamp ? `(${elapsed}s)` : '';
      switch (info.type) {
        case 'compact_start':
          return `${t`Compacting conversation to keep the task running smoothly…`} ${elapsedSuffix}`;
        case 'compact_end':
          if (info.text === 'Compression cancelled.') {
            return t`Compression cancelled.`;
          }
          return t`Conversation compacted.`;
        case 'retry_by_err':
          return `${t`Temporary model issue. Retrying…`}${elapsedSuffix}`;
        case 'retry_by_network':
          return `${t`Connection unstable. Retrying…`}${elapsedSuffix}`;
        case 'stream_error':
          // For BYOK API errors on the latest in-flight message, we render the
          // actionable card instead of text. Historical messages fall through
          // to plain text so we don't surface stale "Use default model" buttons
          // that would silently mutate the current chatbox selection.
          if (isLatest && info.text && isByokApiError(info.text)) {
            return null; // We'll render the card separately
          }
          return info.text || t`Stream error`;
        default:
          return info.text || '';
      }
    };

    const displayText = getDisplayText();

    // Handle BYOK API errors with special card — only on the latest message
    // so historical errors don't render clickable cards that mutate state.
    if (isLatest && info.type === 'stream_error' && info.text && isByokApiError(info.text)) {
      return (
        <div className='mb-2'>
          <ByokApiErrorCard error={info.text} onRetry={onRetry} />
        </div>
      );
    }

    // Regular text display
    if (!displayText) return null;

    // Compact cancellation renders like regular assistant body text (no hint icon)
    if (info.type === 'compact_end' && info.text === 'Compression cancelled.') {
      return (
        <div
          className='text-sm text-black-clear-85-v2'
          style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}
        >
          <span>{displayText}</span>
        </div>
      );
    }

    return (
      <div
        className='flex items-center gap-1 text-sm leading-5 text-black-clear-45-v2'
        style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}
      >
        <HintiLineIcon size={14} />
        <span>{displayText}</span>
      </div>
    );
  },
);
