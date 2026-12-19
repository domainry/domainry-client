import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef } from 'react';

import { formatChatDateDivider, isSameLocalDay } from '@/utils/timestampUtils';
import { useChatMessageContext } from '../hooks/useChatMessageContext';
import { TurnItem } from './MessageList/assistant-message/TurnItem';

/**
 * Renders optimistic pending (un-echoed) user sends as non-virtualized DOM
 * siblings of the virtualized {@link MessageList}. Keeping pending turns out
 * of the virtual window preserves `activeTurn`, totalTurnCount, scroll anchors
 * and key-identity for real turns, eliminating the "push out then bounce back"
 * jump that occurred when a newly-sent turn was appended to the virtual list.
 *
 * When the first pending turn appears (0 -> N), the section is scrolled into
 * view with `block: 'start'` so prior assistant content stays visible above.
 */
interface PendingTurnsSectionProps {
  previousTimestamp?: number;
}

export const PendingTurnsSection = observer(({ previousTimestamp }: PendingTurnsSectionProps) => {
  const { session, project } = useChatMessageContext();
  const pendingTurns = session.pendingTurns;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);
  const dividerLabels = useMemo(() => {
    let prevTs = previousTimestamp;
    return pendingTurns.map(turn => {
      const curTs = turn.userMessageTimestamp ?? turn.assistantTimestamp ?? undefined;
      if (curTs === undefined) return undefined;
      const label =
        prevTs === undefined || !isSameLocalDay(prevTs, curTs)
          ? formatChatDateDivider(curTs)
          : undefined;
      prevTs = curTs;
      return label;
    });
  }, [pendingTurns, previousTimestamp]);

  useEffect(() => {
    const prev = prevCountRef.current;
    const curr = pendingTurns.length;
    prevCountRef.current = curr;
    if (curr <= prev) return;
    const el = containerRef.current;
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }, [pendingTurns.length]);

  if (pendingTurns.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className='max-w-[832px] p-4 pb-6 mx-auto w-full flex flex-col space-y-[1.75rem]'
      data-pending-turns-section
    >
      {pendingTurns.map((turn, index) => (
        <div key={`pending-${turn.userMessageId}`} data-turn-key={`pending-${turn.userMessageId}`}>
          <TurnItem
            turn={turn}
            turnIndex={-1}
            isFirstTurn={false}
            isLastTurn
            project={project}
            dateDividerLabel={dividerLabels[index]}
          />
        </div>
      ))}
    </div>
  );
});
