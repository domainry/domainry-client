import { useRef } from 'react';

export const CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS = 160;

export function useClarificationPresentation(toolId: string, toolStatus: string): boolean {
  const presentationRef = useRef({
    toolId,
    sawStreaming: toolStatus === 'streaming',
  });

  if (presentationRef.current.toolId !== toolId) {
    presentationRef.current = {
      toolId,
      sawStreaming: toolStatus === 'streaming',
    };
  } else if (toolStatus === 'streaming') {
    presentationRef.current.sawStreaming = true;
  }

  // Keep the completed animation state mounted. Removing the animation classes
  // after a timer causes the whole control area to repaint after it has appeared.
  return toolStatus === 'streaming' || presentationRef.current.sawStreaming;
}
