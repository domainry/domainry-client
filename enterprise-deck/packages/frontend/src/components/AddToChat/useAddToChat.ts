/**
 * useAddToChat - 获取 AddToChatService 实例的 Hook
 *
 * 必须在 AddToChatProvider 内部使用
 */

import { useCallback, useContext, useRef } from 'react';
import type { ChatboxController } from '../Chatbox/ChatboxController';
import { AddToChatContext } from './AddToChatProvider';
import { AddToChatTarget, type AddToChatService } from '../../services/addToChat';

export function useAddToChat(): AddToChatService {
  const context = useContext(AddToChatContext);
  if (!context) {
    throw new Error('useAddToChat must be used within AddToChatProvider');
  }
  return context.service;
}

export function useAddToChatOptional(): AddToChatService | null {
  const context = useContext(AddToChatContext);
  return context?.service ?? null;
}

/**
 * Binds Add-to-chat to the controller currently owned by a Chatbox.
 * The returned callback follows the Chatbox controller's availability.
 */
export function useAddToChatControllerBinding(target: AddToChatTarget) {
  const service = useAddToChatOptional();
  const boundControllerRef = useRef<ChatboxController | null>(null);

  return useCallback(
    (controller: ChatboxController | null) => {
      const previousController = boundControllerRef.current;
      if (previousController === controller) return;

      if (previousController && service) {
        service.unbindChatbox(target, previousController);
      }

      boundControllerRef.current = controller;

      if (controller && service) {
        service.bindChatbox(target, controller);
      }
    },
    [service, target],
  );
}
