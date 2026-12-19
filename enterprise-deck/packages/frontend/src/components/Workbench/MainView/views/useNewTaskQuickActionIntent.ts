import { useEffect, useState } from 'react';
import type { ChatboxData } from '@/components/Chatbox/ChatboxData';
import { getQuickActionsForScope, QUICK_ACTIONS_DEMO, quickActionInputToEditorContent } from '@/components/QuickActions/quickActionsConfig';
import { quickActionsModel } from '@/models/QuickActionsModel';
import { consumeNewTaskQuickAction, subscribeToNewTaskQuickAction } from './newTaskQuickActionIntent';

export function useNewTaskQuickActionIntent(chatboxData: ChatboxData) {
  const [requestedQuickAction, setRequestedQuickAction] = useState<{ actionId: string; groupId?: string }>();
  useEffect(() => {
    const applyPendingQuickAction = () => {
      const intent = consumeNewTaskQuickAction();
      if (!intent) return;
      const action = getQuickActionsForScope(
        quickActionsModel.actions ?? QUICK_ACTIONS_DEMO,
        'project',
      ).find(candidate => candidate.id === intent.actionId);
      if (!action || action.kind !== 'explore') return;
      setRequestedQuickAction({ actionId: action.id, groupId: intent.groupId });

      chatboxData.whenChatboxReady(controller => {
        controller.editorController.setDisplayLabel(
          action.id,
          action.label,
          action.icon ?? 'rocket',
          quickActionInputToEditorContent(action),
          action.placeholder,
          action.message,
          'end',
        );
      });
    };

    applyPendingQuickAction();
    return subscribeToNewTaskQuickAction(applyPendingQuickAction);
  }, [chatboxData]);

  return requestedQuickAction;
}
