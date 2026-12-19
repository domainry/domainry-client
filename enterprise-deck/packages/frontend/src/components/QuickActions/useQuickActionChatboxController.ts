import { type RefObject, useCallback, useState } from 'react';
import type { ChatboxController } from '@/components/Chatbox/ChatboxController';

export function useQuickActionChatboxController(
  chatboxRef: RefObject<ChatboxController | null>,
  onControllerChange?: (controller: ChatboxController | null) => void,
) {
  const [controller, setController] = useState<ChatboxController | null>(() => chatboxRef.current);
  const handleControllerChange = useCallback(
    (nextController: ChatboxController | null) => {
      setController(nextController);
      onControllerChange?.(nextController);
    },
    [onControllerChange],
  );

  return { controller, handleControllerChange };
}
