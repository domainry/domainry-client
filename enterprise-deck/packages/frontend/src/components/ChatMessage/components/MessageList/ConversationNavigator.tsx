import type { ChatTurnData, UserMessageBody } from '@verdent/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FixedSizeList, type ListChildComponentProps } from 'react-window';
import { FLOATING_OVERLAY_FRAME_CLASS_NAME } from '@/components/common/FloatingOverlaySurface';
import { useChatMessageContext } from '../../hooks/useChatMessageContext';
import { logSideNavIndex } from './logSideNavIndex';

const NAVIGATOR_MIN_WIDTH = 832;
const NAVIGATOR_ITEM_HEIGHT = 8;
const NAVIGATOR_MAX_HEIGHT = 480;
const NAVIGATOR_FADE_SIZE = 32;

export const CONVERSATION_NAVIGATOR_PREVIEW_CLASS_NAME =
  `${FLOATING_OVERLAY_FRAME_CLASS_NAME} absolute left-[48px] flex w-[320px] flex-col gap-[6px] rounded-[12px] px-3 py-[10px] text-left before:absolute before:-left-[16px] before:top-0 before:h-full before:w-[16px] before:content-[""]`;

export interface ConversationNavigatorItem {
  index: number;
  title: string;
  summary: string;
  files: string[];
}

export interface ConversationNavigatorSlot {
  index: number;
  item?: ConversationNavigatorItem;
}

export function getConversationNavigatorItems(
  turns: ChatTurnData[],
  startIndex = 0,
): ConversationNavigatorItem[] {
  return turns.flatMap((turn, index) => {
    if (!turn.userMessage) return [];
    const title = extractUserMessageText(turn.userMessage);
    if (!title) return [];
    return [
      {
        index: startIndex + index,
        title,
        summary: extractFinalAnswer(turn),
        files: turn.metadata?.checkpoint?.files?.map(file => file.path) ?? [],
      },
    ];
  });
}

export function getConversationNavigatorSlots(
  items: ConversationNavigatorItem[],
  totalCount: number,
): ConversationNavigatorSlot[] {
  const itemsByIndex = new Map(items.map(item => [item.index, item]));
  return Array.from({ length: totalCount }, (_, index) => ({
    index,
    item: itemsByIndex.get(index),
  }));
}

type ConversationNavigatorRowData = {
  slots: ConversationNavigatorSlot[];
  activeIndex: number | null;
  hoveredIndex: number | null;
  onHover: (slot: ConversationNavigatorSlot) => void;
  onLeave: () => void;
  onSelect: (slot: ConversationNavigatorSlot) => void;
};

function ConversationNavigatorRow({
  index,
  style,
  data,
}: ListChildComponentProps<ConversationNavigatorRowData>) {
  const slot = data.slots[index];
  if (!slot) return null;
  const hoverDistance =
    data.hoveredIndex === null
      ? Number.POSITIVE_INFINITY
      : Math.abs(index - data.hoveredIndex);
  const widthClass =
    hoverDistance === 0
      ? 'w-[22px]'
      : hoverDistance === 1
        ? 'w-[16px]'
        : hoverDistance === 2
          ? 'w-[10px]'
          : 'w-[6px]';
  const colorClass =
    hoverDistance === 0 || data.activeIndex === slot.index
      ? 'bg-black-clear-85-v2'
      : hoverDistance <= 2
        ? 'bg-black-clear-25-v2'
        : slot.item
          ? 'bg-black-clear-15-v2'
          : 'bg-black-clear-10-v2';

  return (
    <button
      style={style}
      type='button'
      data-conversation-navigator-index={slot.index}
      aria-label={slot.item?.title ?? `Turn ${slot.index + 1}`}
      className='flex w-[40px] items-center pl-[7px]'
      onMouseEnter={() => data.onHover(slot)}
      onMouseLeave={data.onLeave}
      onFocus={() => data.onHover(slot)}
      onBlur={data.onLeave}
      onClick={() => data.onSelect(slot)}
    >
      <span
        className={`h-[2px] shrink-0 rounded-full transition-[width,background-color] duration-100 ease-out ${widthClass} ${colorClass}`}
      />
    </button>
  );
}

export function ConversationNavigator({
  scrollerId,
  items,
  activeIndex,
  totalCount,
  onSelect,
}: {
  scrollerId: string;
  items: ConversationNavigatorItem[];
  activeIndex: number | null;
  totalCount: number;
  onSelect: (index: number) => void;
}) {
  const { session, project, workspace, managerMode } = useChatMessageContext();
  const [isWide, setIsWide] = useState(false);
  const [isScrollable, setIsScrollable] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [navigatorScrollTop, setNavigatorScrollTop] = useState(0);
  const hoveredTelemetryIndexesRef = useRef(new Set<number>());

  useEffect(() => {
    const scroller = document.getElementById(scrollerId);
    if (!scroller) return;
    const update = () => {
      setIsWide(scroller.clientWidth > NAVIGATOR_MIN_WIDTH);
      setIsScrollable(scroller.scrollHeight > scroller.clientHeight);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    if (scroller.firstElementChild) {
      observer.observe(scroller.firstElementChild);
    }
    return () => observer.disconnect();
  }, [scrollerId]);

  const slots = useMemo(
    () => getConversationNavigatorSlots(items, totalCount),
    [items, totalCount],
  );
  const visible = isWide && isScrollable && slots.length >= 2;
  const navigatorHeight = Math.max(
    NAVIGATOR_ITEM_HEIGHT,
    Math.min(slots.length * NAVIGATOR_ITEM_HEIGHT, NAVIGATOR_MAX_HEIGHT),
  );

  const maxNavigatorScrollTop = Math.max(
    0,
    slots.length * NAVIGATOR_ITEM_HEIGHT - NAVIGATOR_MAX_HEIGHT,
  );
  const hasOverflowAbove = navigatorScrollTop > 1;
  const hasOverflowBelow = navigatorScrollTop < maxNavigatorScrollTop - 1;
  const navigatorMaskImage = hasOverflowAbove
    ? hasOverflowBelow
      ? `linear-gradient(to bottom, transparent 0, black ${NAVIGATOR_FADE_SIZE}px, black calc(100% - ${NAVIGATOR_FADE_SIZE}px), transparent 100%)`
      : `linear-gradient(to bottom, transparent 0, black ${NAVIGATOR_FADE_SIZE}px, black 100%)`
    : hasOverflowBelow
      ? `linear-gradient(to bottom, black 0, black calc(100% - ${NAVIGATOR_FADE_SIZE}px), transparent 100%)`
      : undefined;

  const getTelemetryData = useCallback(
    (index: number) => {
      const scroller = document.getElementById(scrollerId);
      const maxScrollTop = scroller
        ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
        : 0;
      const currentScrollPercent =
        scroller && maxScrollTop > 0 ? (scroller.scrollTop / maxScrollTop) * 100 : 0;
      const targetScrollPercent = totalCount > 1 ? (index / (totalCount - 1)) * 100 : 0;
      return {
        indexId: `idx_et_${index + 1}`,
        indexNo: index + 1,
        indexCount: totalCount,
        currentScrollPercent,
        targetScrollPercent,
      };
    },
    [scrollerId, totalCount],
  );

  const handleHover = useCallback(
    (slot: ConversationNavigatorSlot) => {
      if (!slot.item) return;
      setHoveredIndex(slot.index);
      if (hoveredTelemetryIndexesRef.current.has(slot.index)) return;
      hoveredTelemetryIndexesRef.current.add(slot.index);
      void logSideNavIndex(
        'display',
        { session, project, workspace, managerMode },
        getTelemetryData(slot.index),
      );
    },
    [getTelemetryData, managerMode, project, session, workspace],
  );

  const handleSelect = useCallback(
    (slot: ConversationNavigatorSlot) => {
      void logSideNavIndex(
        'click',
        { session, project, workspace, managerMode },
        getTelemetryData(slot.index),
      );
      onSelect(slot.index);
    },
    [getTelemetryData, managerMode, onSelect, project, session, workspace],
  );
  const handleLeave = useCallback(() => setHoveredIndex(null), []);
  const rowData = useMemo<ConversationNavigatorRowData>(
    () => ({
      slots,
      activeIndex,
      hoveredIndex,
      onHover: handleHover,
      onLeave: handleLeave,
      onSelect: handleSelect,
    }),
    [activeIndex, handleHover, handleLeave, handleSelect, hoveredIndex, slots],
  );
  const hoveredSlot = hoveredIndex === null ? undefined : slots[hoveredIndex];

  return (
    <div
      className={`pointer-events-none sticky top-1/2 z-30 h-0 w-full ${visible ? '' : 'invisible'}`}
      aria-hidden={!visible}
      data-conversation-navigator
      data-conversation-navigator-total-count={totalCount}
      data-conversation-navigator-visible={visible}
    >
      <div className='pointer-events-auto absolute left-0 top-0 flex w-[40px] -translate-y-1/2 flex-col items-center gap-[8px] py-2'>
        <FixedSizeList<ConversationNavigatorRowData>
          height={navigatorHeight}
          width={40}
          itemCount={slots.length}
          itemSize={NAVIGATOR_ITEM_HEIGHT}
          itemData={rowData}
          itemKey={(index, data) => data.slots[index]?.index ?? index}
          overscanCount={8}
          className='[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
          style={
            navigatorMaskImage
              ? {
                  WebkitMaskImage: navigatorMaskImage,
                  maskImage: navigatorMaskImage,
                }
              : undefined
          }
          onScroll={({ scrollOffset }) => setNavigatorScrollTop(scrollOffset)}
        >
          {ConversationNavigatorRow}
        </FixedSizeList>
        {hoveredSlot?.item ? (
          <button
            type='button'
            style={{ top: hoveredSlot.index * NAVIGATOR_ITEM_HEIGHT - navigatorScrollTop }}
            className={CONVERSATION_NAVIGATOR_PREVIEW_CLASS_NAME}
            onMouseEnter={() => handleHover(hoveredSlot)}
            onMouseLeave={handleLeave}
            onClick={() => handleSelect(hoveredSlot)}
          >
            <span className='line-clamp-2 text-[13px] leading-[20px] text-black-clear-85-v2'>
              {hoveredSlot.item.title}
            </span>
            {hoveredSlot.item.summary && (
              <span className='line-clamp-2 text-[12px] leading-[18px] text-black-clear-45-v2'>
                {hoveredSlot.item.summary}
              </span>
            )}
            {hoveredSlot.item.files.length > 0 && (
              <span className='truncate text-[12px] leading-[18px] text-black-clear-45-v2'>
                {hoveredSlot.item.files.map(file => file.split('/').pop()).join(' · ')}
              </span>
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function extractUserMessageText(message: UserMessageBody): string {
  return message.content
    .flatMap(block => block.content)
    .map(content => {
      if (content.type === 'text') return content.text;
      if (content.type === 'command') return content.content ?? content.command;
      if (content.type === 'mention') return content.name;
      return '';
    })
    .join(' ')
    .trim();
}

function extractFinalAnswer(turn: ChatTurnData): string {
  for (let index = turn.agentWorkingTree.messages.length - 1; index >= 0; index--) {
    const message = turn.agentWorkingTree.messages[index];
    if (
      message.type === 'view' &&
      message.textType === 'text' &&
      message.phase === 'final' &&
      message.parentToolUseId == null
    ) {
      return message.text.trim();
    }
  }
  return '';
}
