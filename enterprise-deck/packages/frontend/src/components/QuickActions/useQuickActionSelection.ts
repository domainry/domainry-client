import { useEffect, useRef, useState } from 'react';
import type { NewTaskQuickAction } from './quickActionsConfig';

export function useQuickActionSelection(
  actions: NewTaskQuickAction[],
  isConversation: boolean,
  resetKey: number,
  requestedSelection?: { actionId: string; groupId?: string },
) {
  const requestedActionId = requestedSelection?.actionId;
  const requestedGroupId = requestedSelection?.groupId;
  const [activeActionId, setActiveActionId] = useState<string>();
  const [activeGroupId, setActiveGroupId] = useState<string>();
  const appliedRequestedActionIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    setActiveActionId(undefined);
    setActiveGroupId(undefined);
  }, [resetKey]);

  useEffect(() => {
    const requestKey = JSON.stringify([requestedActionId, requestedGroupId]);
    if (!requestedActionId || appliedRequestedActionIdRef.current === requestKey) return;
    const requestedAction = actions.find(action => action.id === requestedActionId);
    if (!requestedAction || requestedAction.kind !== 'explore') return;
    appliedRequestedActionIdRef.current = requestKey;
    const requestedGroups = requestedAction.promptGroups ?? [];
    setActiveActionId(requestedAction.id);
    setActiveGroupId(
      requestedGroups.find(group => group.id === requestedGroupId)?.id ??
        (!isConversation || requestedGroups.length === 1 ? requestedGroups[0]?.id : undefined),
    );
  }, [actions, isConversation, requestedActionId, requestedGroupId]);

  return { activeActionId, setActiveActionId, activeGroupId, setActiveGroupId };
}
