import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { EditorContent } from '@tiptap/react';
import { cn } from '@verdent/design';
import {
  CornerDownRightIcon,
  DeleteIcon,
  EditPlanWindowIcon,
  LoadingIcon,
  TasksIcon,
} from '@verdent/design/icons';
import { Button, IconButton } from '@verdent/design/v2';
import { QueuedMessage } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { stripGatewayPrefix } from '../../../utils/parseGatewayHeader';
import { EditorController } from '../../RichTextEditor';
import { useOwnedEditorController } from '../../RichTextEditor/useOwnedEditorController';

export interface QueueItemProps {
  testIdPrefix: string;
  item: QueuedMessage;
  isSessionIdle?: boolean;
  onEdit: (item: QueuedMessage) => void;
  onDelete: (id: string) => void;
  onSendNow?: (id: string) => void;
  canSteer?: boolean;
  isSteering?: boolean;
  onSteer?: (id: string) => void;
  onOpenMessageLink: (href: string) => void;
}

export const QueueItem = observer(
  ({
    testIdPrefix,
    item,
    isSessionIdle,
    onEdit,
    onDelete,
    onSendNow,
    canSteer,
    isSteering,
    onSteer,
    onOpenMessageLink,
  }: QueueItemProps) => {
    useLingui();

    const canShowPrimaryAction = item.status === 'pending' || item.status === 'failed';
    const isDraggable = !isSteering && canShowPrimaryAction;
    const queueItemTestId = `${testIdPrefix}-item-${item.id}`;

    const {
      attributes,
      listeners,
      setNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({
      id: item.id,
      disabled: !isDraggable,
    });

    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.5 : 1,
    };

    const primaryAction =
      canSteer && onSteer
        ? {
            testIdSuffix: 'steer',
            label: t`Steer`,
            ariaLabel: isSteering ? t`Steering` : t`Steer`,
            onClick: () => {
              if (isSteering) return;
              onSteer(item.id);
            },
          }
        : isSessionIdle && onSendNow
          ? {
              testIdSuffix: 'send',
              label: t`Send`,
              ariaLabel: t`Send`,
              onClick: () => onSendNow(item.id),
            }
          : null;

    const editorController = useOwnedEditorController(
      () =>
        new EditorController({
          readonly: true,
          messageLinkLeadingIcon: 'globe',
          useMessage: stripGatewayPrefix(item.message),
          onOpenMessageLink,
          extensions: {
            slashCommand: { enable: true, getProjectCommandsDir: () => '' },
            mention: {
              enable: true,
              context: { getWorkingDir: () => '', getProjectId: () => undefined },
            },
          },
        }),
      [item.message, onOpenMessageLink],
    );

    if (!editorController) return null;

    return (
      <div
        data-testid={queueItemTestId}
        data-queue-status={item.status}
        ref={setNodeRef}
        style={style}
        {...(isDraggable ? attributes : {})}
        {...(isDraggable ? listeners : {})}
        className={cn(
          'group flex min-h-7 items-center gap-1.5 rounded-[8px] px-2 py-1 touch-none',
          'text-[13px] leading-5 text-black-clear-85-v2',
          'transition-colors duration-150 hover:bg-black-clear-4-v2',
          isDraggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default',
          isDragging && 'z-50',
          item.status === 'editing' && 'bg-black-clear-4-v2',
        )}
      >
        <TasksIcon
          size={14}
          className={cn(
            'shrink-0',
            item.status === 'pending' && 'text-black-clear-65-v2',
            item.status === 'sending' && 'animate-pulse text-status-info-info-v2',
            item.status === 'failed' && 'text-status-error-error-v2',
            item.status === 'editing' && 'text-status-warning-warning-v2',
          )}
          aria-hidden='true'
        />
        <div
          className='queue-item-content message-link-composer message-link-readonly flex-1 min-w-0 overflow-hidden [&_.tiptap]:line-clamp-1'
          onPointerDown={event => {
            if (
              event.target instanceof Element &&
              event.target.closest('[data-message-url]')
            ) {
              event.stopPropagation();
            }
          }}
          onKeyDown={event => {
            if (
              (event.code === 'Enter' || event.code === 'Space') &&
              event.target instanceof Element &&
              event.target.closest('[data-message-url]')
            ) {
              event.stopPropagation();
            }
          }}
        >
          <EditorContent editor={editorController.editor} readOnly />
        </div>
        <div
          className='flex items-center gap-1'
          onPointerDown={event => event.stopPropagation()}
          onClick={event => event.stopPropagation()}
        >
          <div className='flex items-center gap-1'>
            <IconButton
              icon={<EditPlanWindowIcon className='w-3 h-3' />}
              size={20}
              onPress={() => onEdit(item)}
              tooltip={t`Edit`}
              aria-label={t`Edit`}
              isDisabled={isSteering}
              data-testid={`${queueItemTestId}-edit`}
            />
            <IconButton
              icon={<DeleteIcon className='w-3 h-3' />}
              size={20}
              onPress={() => onDelete(item.id)}
              tooltip={t`Delete`}
              aria-label={t`Delete`}
              isDisabled={isSteering}
              data-testid={`${queueItemTestId}-delete`}
            />
          </div>
          {primaryAction && canShowPrimaryAction && (
            <Button
              variant='ghost'
              size={20}
              onPress={primaryAction.onClick}
              isDisabled={isSteering}
              aria-busy={isSteering}
              aria-label={primaryAction.ariaLabel}
              title={primaryAction.ariaLabel}
              data-testid={`${queueItemTestId}-${primaryAction.testIdSuffix}`}
            >
              {isSteering ? (
                <LoadingIcon
                  size={12}
                  className='shrink-0 animate-spin text-black-clear-35-v2'
                  aria-hidden='true'
                />
              ) : (
                <CornerDownRightIcon size={12} />
              )}
              <span>{primaryAction.label}</span>
            </Button>
          )}
        </div>
      </div>
    );
  },
);
