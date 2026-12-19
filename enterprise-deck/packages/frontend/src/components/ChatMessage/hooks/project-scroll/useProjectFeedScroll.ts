import { useRef } from 'react';
import { useAutoScroll } from './useAutoScroll';
import { useScrollAnchor } from './useScrollAnchor';

export function useProjectFeedScroll(options: {
  nodeScrollerId: string;
  viewId: string;
  initialized: boolean;
  layoutReady: boolean;
  locating: boolean;
  streaming: boolean;
}) {
  const { nodeScrollerId, viewId, initialized, layoutReady, locating, streaming } = options;
  const sessionSwitchTimeRef = useRef<number>(Date.now());

  const { programmaticScrollIntentRef, scrollToBottom, writeScrollTop } = useAutoScroll({
    nodeScrollerId,
    initialized,
    streaming,
    initialAtBottom: layoutReady && !locating,
    sessionSwitchTimeRef,
  });

  const { commitLocatedPosition } = useScrollAnchor({
    nodeScrollerId,
    switchKey: viewId,
    initialized,
    layoutReady,
    restoreEnabled: !streaming,
    programmaticScrollIntentRef,
    sessionSwitchTimeRef,
    writeScrollTop,
  });

  return { scrollToBottom, commitLocatedPosition };
}
