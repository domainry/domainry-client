import styled from '@emotion/styled';
import { Trans } from '@lingui/react/macro';
import { EditorContent } from '@tiptap/react';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';
import type { AvatarColor } from '@/components/SettingsPage/PresetAvatar';
import { EditorController, ImageAttachmentView } from '../../../../RichTextEditor';
import { AssistantAvatar } from '../assistant-message/AssistantAvatar';

const MAX_COLLAPSED_HEIGHT = 180;

const ReadonlyMessageContent = styled(EditorContent)`
  width: 100%;

  .message-link {
    color: inherit;
    cursor: pointer;
    direction: ltr;
    overflow-wrap: anywhere;
    text-decoration-line: underline;
    text-decoration-thickness: 0.5px;
    text-underline-offset: 2px;
    unicode-bidi: isolate;
    word-break: break-all;

    &:hover {
      color: var(--color-status-info-info-v2);
    }
  }

  .message-link-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 1lh;
    margin-left: 3px;
    margin-right: 3px;
    color: inherit;
    cursor: pointer;
    line-height: inherit;
    vertical-align: bottom;

    &:hover,
    &:has(+ [data-message-link-confirmed] .message-link:hover) {
      color: var(--color-status-info-info-v2);
    }
  }

  .message-link-icon:hover
    + [data-message-link-confirmed]
    .message-link {
    color: var(--color-status-info-info-v2);
  }

  .message-link-icon svg {
    flex: none;
    width: 14px;
    height: 14px;
  }

  .message-link-presentation-queued & {
    .message-link {
      color: var(--color-status-info-info-v2);
      text-decoration-line: none;
    }

    .message-link:hover {
      text-decoration-line: underline;
    }

    .message-link-icon {
      margin-left: 2px;
      color: var(--color-status-info-info-v2);
    }
  }

`;

export interface ReadonlyMessageProps {
  controller: EditorController;
  initiatedByManager?: boolean;
  managerName?: string;
  managerAvatarColor?: AvatarColor | 'custom';
  managerCustomAvatar?: string;
  replyTo?: { message_id: string; author: string; text: string };
  onReplyToClick?: () => void;
  /**
   * When true, the bubble reacts to hover on its parent `.group` (background
   * tint + halo). Used by the Manager main chat where hover also reveals the
   * Reply button. Worker / task sessions should keep the bubble static.
   */
  hoverHighlight?: boolean;
  className?: string;
  contextLabel?: string;
  onContextClick?: () => void;
}

export const UserMessage = observer(
  ({
    controller,
    initiatedByManager,
    managerName,
    managerAvatarColor,
    managerCustomAvatar,
    replyTo,
    onReplyToClick,
    hoverHighlight = false,
    className,
    contextLabel,
    onContextClick,
  }: ReadonlyMessageProps) => {
    const hoverClasses = hoverHighlight
      ? 'group-hover:bg-black-clear-2-v2 group-hover:shadow-[0_0_0_8px_var(--color-black-clear-2-v2)]'
      : '';
    const hasImages = controller.imageAttachmentController.attachedImages.length > 0;
    const hasBubbleContent =
      initiatedByManager || !!replyTo || !controller.editor.isEmpty;

    const wrapperRef = useRef<HTMLDivElement>(null);
    const [needsFold, setNeedsFold] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
    const needsFoldRef = useRef(false);
    const isExpandedRef = useRef(false);

    useEffect(() => {
      const el = wrapperRef.current;
      if (!el) return;
      const check = () => {
        if (needsFoldRef.current && !isExpandedRef.current) return;
        const isTall = el.scrollHeight > MAX_COLLAPSED_HEIGHT;
        needsFoldRef.current = isTall;
        setNeedsFold(isTall);
      };
      const rafId = requestAnimationFrame(check);
      const ro = new ResizeObserver(check);
      ro.observe(el);
      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
      };
    }, []);

    const collapsedStyle =
      needsFold && !isExpanded
        ? {
            maxHeight: `${MAX_COLLAPSED_HEIGHT}px`,
            overflow: 'hidden' as const,
            WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 70%, transparent 100%)',
            maskImage: 'linear-gradient(to bottom, black 0%, black 70%, transparent 100%)',
          }
        : undefined;

    return (
      <div className='flex w-fit max-w-full flex-col items-end gap-2'>
        {hasImages && (
          <ImageAttachmentView
            className='!p-0 max-w-full'
            controller={controller.imageAttachmentController}
            readonly
          />
        )}
        {hasBubbleContent && (
          <div
            className={`user-message-bubble w-fit max-w-full flex flex-col gap-2 border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-user-background-v2 ${hoverClasses} px-3 py-2 rounded-[12px] overflow-hidden text-sm leading-[22px] text-black-clear-100-85-v2 break-words ${className ?? ''}`}
          >
            {contextLabel &&
              (onContextClick ? (
                <button
                  type='button'
                  className='w-fit text-left text-[11px] font-normal leading-4 text-black-clear-45-v2 hover:text-black-clear-65-v2'
                  onClick={onContextClick}
                >
                  {contextLabel}
                </button>
              ) : (
                <span className='text-[11px] font-normal leading-4 text-black-clear-45-v2'>
                  {contextLabel}
                </span>
              ))}
            {initiatedByManager && (
              <AssistantAvatar
                name={managerName}
                avatarColor={managerAvatarColor}
                customAvatar={managerCustomAvatar}
                size={20}
                useWebp
                nameClassName='text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 truncate'
              />
            )}
            {replyTo &&
              (onReplyToClick ? (
                <button
                  type='button'
                  className='flex items-center gap-[4px] text-left w-full cursor-pointer'
                  onClick={onReplyToClick}
                >
                  <div className='w-[2px] h-[12px] bg-black-clear-45-v2 shrink-0' />
                  <p className='flex-1 min-w-0 text-[12px] leading-[18px] text-black-clear-45-v2 truncate'>
                    {replyTo.author
                      ? `Reply to ${replyTo.author} : ${replyTo.text}`
                      : replyTo.text}
                  </p>
                </button>
              ) : (
                <div className='flex items-center gap-[4px] w-full'>
                  <div className='w-[2px] h-[12px] bg-black-clear-45-v2 shrink-0' />
                  <p className='flex-1 min-w-0 text-[12px] leading-[18px] text-black-clear-45-v2 truncate'>
                    {replyTo.author
                      ? `Reply to ${replyTo.author} : ${replyTo.text}`
                      : replyTo.text}
                  </p>
                </div>
              ))}
            {!controller.editor.isEmpty && (
              <div className='flex flex-col gap-[6px]'>
                <div
                  ref={wrapperRef}
                  className='w-full'
                  style={collapsedStyle}
                >
                  <ReadonlyMessageContent editor={controller.editor} readOnly />
                </div>
                {needsFold && (
                  <button
                    type='button'
                    data-readonly-feed-interaction='allow'
                    className='text-[11px] leading-[16px] text-black-clear-45-v2 hover:text-black-clear-65-v2 cursor-pointer text-left'
                    onClick={() => {
                      const next = !isExpanded;
                      isExpandedRef.current = next;
                      setIsExpanded(next);
                    }}
                  >
                    {isExpanded ? <Trans>Show less</Trans> : <Trans>Show more</Trans>}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  },
);
