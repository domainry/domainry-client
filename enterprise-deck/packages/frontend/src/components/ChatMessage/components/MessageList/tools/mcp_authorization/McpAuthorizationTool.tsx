import { appViewModel } from '@/components/AppViewModel';
import { MCPUnauthorizedCard } from '@/components/ChatMessage/components/MessageList/assistant-message/MCPUnauthorizedCard';
import { ChatMessageContext } from '@/components/ChatMessage/context/ChatMessageContext';
import ShinyText from '@/components/ShinyText';
import { mcpCacheService } from '@/services/MCPCacheService';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { McpIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useContext, useEffect, useRef } from 'react';

import type { BaseToolProps } from '../../hooks/helpers';

/**
 * MCP 鉴权交互：仅展示 MCPUnauthorizedCard，无工具标题栏；用户提交后整段不再渲染。
 */
const McpAuthorizationTool: React.FC<BaseToolProps> = observer(({ tool }) => {
  useLingui();
  const context = useContext(ChatMessageContext);
  const session = context?.session;
  const toolInput = tool.toolInput as { server_name?: string; serverName?: string } | null;
  const rawServerName =
    typeof toolInput?.server_name === 'string'
      ? toolInput.server_name
      : typeof toolInput?.serverName === 'string'
        ? toolInput.serverName
        : '';
  const serverName = rawServerName.trim();
  // 必须在 render 中读取 auth 状态，observer 才能订阅 MobX，OAuth 完成后才会重跑下方 effect
  const mcpAuthStatus = serverName
    ? mcpCacheService.getMCPAuthState(serverName)?.status
    : undefined;
  const isResponded = tool.userPendingStatus === 'done' || tool.userPendingStatus === 'skip';
  const controlSubmittedRef = useRef(false);
  // Capture the auth state at the pending boundary so a stale authenticated
  // cache entry cannot auto-submit and loop after a remote token expires.
  const initialAuthStatusRef = useRef<typeof mcpAuthStatus | undefined>(undefined);

  const sendSubmit = useCallback(async () => {
    if (!session || !serverName || controlSubmittedRef.current) return;
    controlSubmittedRef.current = true;
    try {
      await session.sendControlMessage('submit_mcp_auth', tool.id, {
        server_name: serverName,
        status: 'authorized',
      });
    } catch (error) {
      controlSubmittedRef.current = false;
      appViewModel.showErrorToast(t`Failed to submit MCP authorization`, error);
    }
  }, [session, serverName, tool.id]);

  const sendSkip = useCallback(async () => {
    if (!session || !serverName || controlSubmittedRef.current) return;
    controlSubmittedRef.current = true;
    try {
      await session.sendControlMessage('submit_mcp_auth', tool.id, {
        server_name: serverName,
        status: 'skipped',
      });
    } catch (error) {
      controlSubmittedRef.current = false;
      appViewModel.showErrorToast(t`Failed to skip MCP authorization`, error);
    }
  }, [session, serverName, tool.id]);

  useEffect(() => {
    controlSubmittedRef.current = false;
    initialAuthStatusRef.current = undefined;
  }, [tool.id]);

  // 当会话已进入 pending 且本地已是已鉴权状态，自动提交（含用户在 pending 前就完成 OAuth 的情况）
  useEffect(() => {
    if (!session || !serverName || tool.userPendingStatus !== 'pending') return;
    if (controlSubmittedRef.current) return;
    // 锚定 pending 那一刻的初始状态。后续如果 status 从非 authenticated 翻转到
    // authenticated，才视为「用户真的完成了重新授权」，触发 sendSubmit。
    if (initialAuthStatusRef.current === undefined) {
      initialAuthStatusRef.current = mcpAuthStatus;
    }
    if (mcpAuthStatus !== 'authenticated') return;
    // 只在「初始非 authenticated → 现在 authenticated」的真实翻转时提交，避免读到
    // 已经失效但 deck 还没降级的 stale authenticated。
    if (initialAuthStatusRef.current === 'authenticated') return;
    void sendSubmit();
  }, [session, serverName, tool.userPendingStatus, sendSubmit, tool.id, mcpAuthStatus]);

  if (!serverName || tool.toolStatus === 'streaming') {
    return null;
  }

  // 已提交 control 后不再占位，避免重复展示「MCP 鉴权」类文案
  if (isResponded) {
    return null;
  }

  // Once agent_pending arrives, the authorization card replaces the temporary loader.
  const isAwaitingParams = tool.toolStatus === 'calling' && tool.userPendingStatus !== 'pending';

  if (isAwaitingParams) {
    return (
      <div
        className='flex min-h-5 items-center gap-1 text-[14px] leading-5 text-black-clear-65-v2'
        style={{ marginBlock: 'var(--tool-row-block-padding, 8px)' }}
      >
        <McpIcon size={14} className='shrink-0 text-black-clear-45-v2' aria-hidden />
        <ShinyText>{t`Preparing authorization…`}</ShinyText>
      </div>
    );
  }

  if (tool.userPendingStatus !== 'pending') {
    return null;
  }

  return (
    <div className='w-full min-w-0'>
      <MCPUnauthorizedCard
        serverName={serverName}
        onSkip={() => {
          void sendSkip();
        }}
      />
    </div>
  );
});

export default McpAuthorizationTool;
