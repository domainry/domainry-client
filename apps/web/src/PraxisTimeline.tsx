import { memo, useMemo, useRef, useLayoutEffect } from 'react';
import { ConversationTimeline as Timeline, type ConversationTimelineProps } from '@/v4/ConversationTimeline';

// WebKit chains wheel input to the timeline even when its absolutely positioned
// composer is outside the scrollport. Leave native scrolling to nested editors.
function containComposerWheel(event: WheelEvent, dock: HTMLElement) {
  if (!event.deltaY || event.ctrlKey || event.defaultPrevented) return;
  const path = event.composedPath();
  if (!path.includes(dock)) return;
  // The timeline exits follow mode in React's capture phase, before native scrolling.
  event.stopPropagation();
  for (const node of path) {
    if (node === dock) break;
    if (!(node instanceof HTMLElement) || node.scrollHeight <= node.clientHeight) continue;
    if (!/^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)) continue;
    if (event.deltaY < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight) return;
  }
  event.preventDefault();
}

// Keep the same composer subtree when the centered draft becomes a running turn.
// Timeline measures the entire dock, including approval cards and multiline input.
export const ConversationTimeline = memo(function PraxisTimeline(props: ConversationTimelineProps) {
  const { bottomDock, centerEmptyStateWithDock, floatingComposerDock } = props;
  const reserveDock = Boolean(bottomDock && !centerEmptyStateWithDock && !floatingComposerDock);
  const dockRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = dockRef.current;
    if (!element || !reserveDock) return;
    const capture = (event: WheelEvent) => containComposerWheel(event, element);
    element.ownerDocument.addEventListener('wheel', capture, { capture: true, passive: false });
    return () => element.ownerDocument.removeEventListener('wheel', capture, true);
  }, [reserveDock]);
  const dock = useMemo(() => bottomDock && (
    <div
      ref={dockRef}
      style={reserveDock ? { maxWidth: 952, marginInline: 'auto', padding: '0 8px 16px' } : undefined}
    >
      {bottomDock}
    </div>
  ), [bottomDock, reserveDock]);

  return <Timeline {...props} floatingComposerDock={floatingComposerDock || reserveDock} bottomDock={dock} />;
});
