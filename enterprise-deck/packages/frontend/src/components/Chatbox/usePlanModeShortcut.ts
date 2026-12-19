import { useCallback, useEffect, useMemo, useRef } from 'react';
import { appController } from '../../models/AppController';
import type { ChatboxController } from './ChatboxController';

interface UsePlanModeShortcutOptions {
  controller: ChatboxController;
  enabled: boolean;
  externalAgentRestricted: boolean;
  isMultiModelChild: boolean;
  managerMode: boolean;
  modeLocked: boolean;
}

export function usePlanModeShortcut({
  controller,
  enabled,
  externalAgentRestricted,
  isMultiModelChild,
  managerMode,
  modeLocked,
}: UsePlanModeShortcutOptions) {
  const focusedRef = useRef(false);

  useEffect(() => {
    return () => {
      focusedRef.current = false;
      appController.shortcut.removeContext('mainAgentChatboxFocused');
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    return appController.shortcut.listenCommand(
      'workbench.chatPanel.chatbox.togglePlanMode',
      () => {
        if (
          !focusedRef.current ||
          managerMode ||
          modeLocked ||
          isMultiModelChild ||
          externalAgentRestricted
        ) {
          return;
        }
        controller.chatboxData.setUserConfiged();
        controller.chatboxData.setPlanMode(!controller.chatboxData.planMode);
      },
    );
  }, [
    controller,
    enabled,
    externalAgentRestricted,
    isMultiModelChild,
    managerMode,
    modeLocked,
  ]);

  const onFocus = useCallback(() => {
    focusedRef.current = true;
    appController.shortcut.addContext('mainAgentChatboxFocused');
  }, []);
  const onBlur = useCallback(() => {
    focusedRef.current = false;
    appController.shortcut.removeContext('mainAgentChatboxFocused');
  }, []);

  return useMemo(() => ({ onBlur, onFocus }), [onBlur, onFocus]);
}
