/**
 * AddToChatProvider - 为 workspace 提供 AddToChatService 实例
 *
 * 职责：
 * 1. 为每个 Provider（Workbench / 独立会话面板）创建稳定的 AddToChatService 实例
 * 2. 通过 Context 向子组件提供 service
 * 3. 管理 service 的生命周期
 */

import React, { createContext, useEffect, useMemo } from 'react';
import { AddToChatService, AddToChatTarget } from '../../services/addToChat';

interface AddToChatContextValue {
  service: AddToChatService;
}

export const AddToChatContext = createContext<AddToChatContextValue | null>(null);

/**
 * 当前窗口内活跃的 AddToChatService。Workbench 根的 Provider 在 mount 时登记、
 * unmount 时清除。设置弹窗（GlobalSettingsModalHost）挂在 Workbench 之外、
 * 拿不到 Context，可通过此 getter 访问当前 Workbench 的 service，从而把
 * 「Add to chat」插入到 New Task 等已注册 chatbox 的输入框。
 */
let activeAddToChatService: AddToChatService | null = null;

export function getActiveAddToChatService(): AddToChatService | null {
  return activeAddToChatService;
}

export interface AddToChatProviderProps {
  workspaceId: string;
  children: React.ReactNode;
}

export const AddToChatProvider: React.FC<AddToChatProviderProps> = props => {
  const { children } = props;
  // Add-to-Chat routes across utility tabs and project/workspace changes. Keep
  // the service scoped to this Provider's lifetime; the currently mounted
  // Chatbox owns the target binding and replaces it as navigation settles.
  // Recreating the service for workspaceId would strand an in-flight Knowledge
  // insertion on the old instance while the destination Chatbox binds to the new one.
  const service = useMemo(() => new AddToChatService(), []);

  // 清理：在 Provider 卸载时注销 chatbox
  useEffect(() => {
    activeAddToChatService = service;
    return () => {
      service.unbindChatbox(AddToChatTarget.Main);
      if (activeAddToChatService === service) {
        activeAddToChatService = null;
      }
    };
  }, [service]);

  const value = useMemo(() => ({ service }), [service]);

  return <AddToChatContext.Provider value={value}>{children}</AddToChatContext.Provider>;
};
