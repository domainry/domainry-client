import { type RefObject, useCallback, useEffect, useState } from 'react';
import type { ChatboxController } from '@/components/Chatbox/ChatboxController';
import {
  type NewTaskPromptOption,
  type NewTaskQuickAction,
  quickActionInputToEditorContent,
} from './quickActionsConfig';

type ExploreQuickAction = Extract<NewTaskQuickAction, { kind: 'explore' }>;

export function useManagerQuickActions({
  chatboxRef,
  controller,
  sessionId,
}: {
  chatboxRef: RefObject<ChatboxController | null>;
  controller?: ChatboxController | null;
  sessionId: string;
}) {
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const editorController = controller?.editorController ?? chatboxRef.current?.editorController;
    if (!editorController) return;
    setResetKey(value => value + 1);
    return editorController.addDisplayLabelRemoveHandler(() => {
      setResetKey(value => value + 1);
    });
  }, [sessionId, chatboxRef, controller]);

  const handleExplore = useCallback(
    (action: ExploreQuickAction) => {
      chatboxRef.current?.editorController.setDisplayLabel(
        action.id,
        action.label,
        action.icon ?? 'rocket',
        quickActionInputToEditorContent(action),
        action.placeholder,
        action.message,
        'end',
      );
    },
    [chatboxRef],
  );

  const handleDirectSend = useCallback(
    (message: string) => {
      void chatboxRef.current?.send('button', [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: message }],
        },
      ]);
    },
    [chatboxRef],
  );

  const handlePromptSelect = useCallback(
    (action: ExploreQuickAction, prompt: NewTaskPromptOption) => {
      chatboxRef.current?.editorController.setDisplayLabel(
        action.id,
        action.label,
        action.icon ?? 'rocket',
        quickActionInputToEditorContent(prompt),
        action.placeholder,
        action.message,
        'document-start',
      );
    },
    [chatboxRef],
  );

  return {
    resetKey,
    handleExplore,
    handleDirectSend,
    handlePromptSelect,
  };
}
