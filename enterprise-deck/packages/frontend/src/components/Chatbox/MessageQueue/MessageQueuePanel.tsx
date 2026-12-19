import {
  closestCenter,
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ArrowDownAIcon, ArrowUpAIcon } from '@verdent/design/icons';
import { QueuedMessage } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { QueueRenderSnapshotContext } from './logQueueRenderSnapshot';
import { logQueueRenderSnapshot } from './logQueueRenderSnapshot';
import { QueueItem } from './QueueItem';

export interface MessageQueuePanelProps {
  /** Stable, caller-owned selector scope; must not depend on telemetry. */
  testIdPrefix: string;
  /** Stable queue owner for interaction and telemetry. */
  sessionId: string;
  messages: QueuedMessage[];
  isSessionIdle?: boolean;
  onEdit: (item: QueuedMessage) => void;
  onDelete: (id: string) => void;
  onReorder: (messageId: string, newIndex: number) => void;
  onSendNow?: (id: string) => void;
  canSteer?: (id: string) => boolean;
  isSteering?: (id: string) => boolean;
  onSteer?: (id: string) => void;
  onResume?: () => void;
  onOpenMessageLink: (href: string) => void;
  queueRenderTelemetry?: Omit<QueueRenderSnapshotContext, 'renderSurface'>;
}

export const MessageQueuePanel = observer(
  ({
    testIdPrefix,
    sessionId,
    messages,
    isSessionIdle,
    onEdit,
    onDelete,
    onReorder,
    onSendNow,
    canSteer,
    isSteering,
    onSteer,
    onResume,
    onOpenMessageLink,
    queueRenderTelemetry,
  }: MessageQueuePanelProps) => {
    useLingui();
    const [isExpanded, setIsExpanded] = useState(true);
    const [hasHiddenMessagesBelow, setHasHiddenMessagesBelow] = useState(false);
    const queueListRef = useRef<HTMLDivElement>(null);
    const isInterruptedPaused = messages.some(
      message => message.pausedReason === 'interrupted',
    );

    const sensors = useSensors(
      useSensor(PointerSensor, {
        activationConstraint: {
          distance: 4,
        },
      }),
      useSensor(KeyboardSensor, {
        coordinateGetter: sortableKeyboardCoordinates,
      }),
    );

    const handleDragEnd = (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const oldIndex = messages.findIndex(m => m.id === active.id);
      const newIndex = messages.findIndex(m => m.id === over.id);

      if (oldIndex !== -1 && newIndex !== -1) {
        onReorder(active.id as string, newIndex);
      }
    };

    const queueRenderSignature = useMemo(
      () =>
        JSON.stringify(
          messages.map(message => [message.id, message.status, message.pausedReason]),
        ),
      [messages],
    );
    const lastQueueRenderSignature = useRef<string | null>(null);
    const updateQueueOverflow = useCallback(() => {
      const queueList = queueListRef.current;
      if (!queueList) {
        setHasHiddenMessagesBelow(false);
        return;
      }

      setHasHiddenMessagesBelow(
        queueList.scrollTop + queueList.clientHeight < queueList.scrollHeight - 1,
      );
    }, []);

    useEffect(() => {
      if (messages.length === 0) return;
      if (lastQueueRenderSignature.current === queueRenderSignature) return;
      lastQueueRenderSignature.current = queueRenderSignature;

      logQueueRenderSnapshot({
        context: {
          renderSurface: 'queue_panel',
          ...queueRenderTelemetry,
        },
        messages,
      });
    }, [messages, queueRenderSignature, queueRenderTelemetry]);

    useEffect(() => {
      updateQueueOverflow();
    }, [isExpanded, queueRenderSignature, updateQueueOverflow]);

    if (messages.length === 0) {
      return null;
    }

    return (
      <div
        data-testid={testIdPrefix}
        data-session-id={sessionId}
        data-queue-count={messages.length}
        className='relative mb-[4px] flex w-full flex-col overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-1 backdrop-blur-[15px]'
      >
        <div className='flex items-center gap-1'>
          <button
            type='button'
            className='flex h-6 min-w-0 flex-1 items-center justify-start gap-1 rounded-[8px] px-2 text-left text-[12px] font-normal leading-[18px] text-black-clear-65-v2 transition-colors hover:bg-black-clear-4-v2 hover:text-black-clear-100-v2 active:bg-black-clear-6-v2'
            onClick={() => setIsExpanded(!isExpanded)}
            data-testid={`${testIdPrefix}-toggle`}
            aria-expanded={isExpanded}
          >
            {isExpanded ? (
              <ArrowDownAIcon size={14} className='shrink-0' />
            ) : (
              <ArrowUpAIcon size={14} className='shrink-0' />
            )}
            <div className='truncate'>{`${messages.length} ${t`Queued`}`}</div>
          </button>
          {isInterruptedPaused && (
            <div
              className='flex h-6 shrink-0 items-center gap-2 pr-4 text-[12px] leading-[18px]'
              title={t`Queue stopped`}
            >
              <span className='text-black-clear-45-v2'>{t`Queue stopped`}</span>
              {onResume && (
                <button
                  type='button'
                  className='font-medium text-black-clear-65-v2 transition-colors hover:text-black-clear-100-v2'
                  onClick={onResume}
                  aria-label={t`Continue`}
                >
                  {t`Continue`}
                </button>
              )}
            </div>
          )}
        </div>
        {isExpanded && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={messages.map(m => m.id)} strategy={verticalListSortingStrategy}>
              <div
                ref={queueListRef}
                className='mt-0.5 flex max-h-[144px] flex-col gap-px overflow-y-auto overscroll-contain'
                style={
                  hasHiddenMessagesBelow
                    ? {
                        WebkitMaskImage:
                          'linear-gradient(to bottom, black 0, black calc(100% - 24px), transparent 100%)',
                        maskImage:
                          'linear-gradient(to bottom, black 0, black calc(100% - 24px), transparent 100%)',
                      }
                    : undefined
                }
                onScroll={updateQueueOverflow}
              >
                {messages.map(item => (
                  <QueueItem
                    key={item.id}
                    testIdPrefix={testIdPrefix}
                    item={item}
                    isSessionIdle={isSessionIdle}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onSendNow={onSendNow}
                    canSteer={canSteer?.(item.id) ?? false}
                    isSteering={isSteering?.(item.id) ?? false}
                    onSteer={onSteer}
                    onOpenMessageLink={onOpenMessageLink}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    );
  },
);
