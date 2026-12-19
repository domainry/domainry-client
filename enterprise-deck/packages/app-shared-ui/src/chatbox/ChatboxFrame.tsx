import { cn } from '@verdent/design/v2';
import type { DragEvent, KeyboardEvent, ReactNode, RefObject } from 'react';

export const CHATBOX_WRAPPER_CLASSNAME =
  'chatbox-wrapper bg-background-feed-AI-background-v2 border-black-clear-10-v2 border-[0.5px] border-solid rounded-[16px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] text-foreground-800 w-full transition-all duration-200 gap-2 pb-2 relative';

const CHATBOX_INTERACTION_CLASSNAME =
  'hover:border-black-clear-15-v2 focus-within:!border-black-clear-25-v2';

export interface ChatboxFrameProps {
  /** Stable owner-scoped identifier supplied by the conversation surface. */
  testId?: string;
  queueEditingTestId?: string;
  rootClassName?: string;
  wrapperRef?: RefObject<HTMLDivElement | null>;
  wrapperClassName?: string;
  editorAreaClassName?: string;
  bottomBarClassName?: string;
  leftSideClassName?: string;
  rightSideClassName?: string;
  isDragging?: boolean;
  isQueueEditing?: boolean;
  compactLayout?: boolean;
  queueEditingContent: ReactNode;
  editorTopContent?: ReactNode;
  quoteContent?: ReactNode;
  editor: ReactNode;
  leftControls: ReactNode;
  rightControls: ReactNode;
  afterFrame?: ReactNode;
  onDropCapture?: (event: DragEvent<HTMLDivElement>) => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnter?: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (event: DragEvent<HTMLDivElement>) => void;
  onKeyDownCapture?: (event: KeyboardEvent<HTMLDivElement>) => void;
}

export function ChatboxFrame({
  testId,
  queueEditingTestId,
  rootClassName,
  wrapperRef,
  wrapperClassName,
  editorAreaClassName,
  bottomBarClassName,
  leftSideClassName,
  rightSideClassName,
  isDragging = false,
  isQueueEditing = false,
  compactLayout = false,
  queueEditingContent,
  editorTopContent,
  quoteContent,
  editor,
  leftControls,
  rightControls,
  afterFrame,
  onDropCapture,
  onDragOver,
  onDragEnter,
  onDragLeave,
  onKeyDownCapture,
}: ChatboxFrameProps) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'project-message-wrapper relative flex w-full flex-col justify-between rounded-[12px]',
        rootClassName,
      )}
    >
      <div
        ref={wrapperRef}
        className={cn(
          CHATBOX_WRAPPER_CLASSNAME,
          CHATBOX_INTERACTION_CLASSNAME,
          isDragging && 'ring-1 ring-default-400 dark:ring-default-300',
          compactLayout && 'h-[70px] !gap-0 pb-0',
          wrapperClassName,
        )}
        onDropCapture={onDropCapture}
        onDragOver={onDragOver}
        onDragEnter={onDragEnter}
        onDragLeave={onDragLeave}
        onKeyDownCapture={onKeyDownCapture}
        data-testid={testId ? `${testId}-frame` : undefined}
      >
        <div
          className={cn(
            'absolute left-0 right-0 flex w-full items-center gap-[6px] rounded-t-[16px] border border-t-0 border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 px-3 py-[6px] transition-opacity duration-200',
            isQueueEditing ? 'opacity-100' : 'opacity-0 pointer-events-none',
          )}
          data-testid={queueEditingTestId}
          inert={!isQueueEditing}
          data-queue-editing={isQueueEditing}
        >
          {queueEditingContent}
        </div>

        <div
          className={cn(
            'flex flex-col gap-2 px-3 pt-3 transition-[padding] duration-400',
            isQueueEditing && 'pt-10',
            compactLayout && 'h-[70px] !gap-0 pb-0',
            editorAreaClassName,
          )}
        >
          {editorTopContent}
          {quoteContent}
          {editor}
        </div>

        <div
          className={cn(
            'flex items-center justify-between px-3',
            bottomBarClassName,
          )}
        >
          <div
            className={cn(
              'left-side flex min-w-0 flex-1 items-center gap-2 pr-[20px]',
              leftSideClassName,
            )}
          >
            {leftControls}
          </div>
          <div
            className={cn(
              'right-side flex shrink-0 items-center gap-3',
              rightSideClassName,
            )}
          >
            {rightControls}
          </div>
        </div>
      </div>
      {afterFrame}
    </div>
  );
}
