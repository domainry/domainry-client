import { plural, t } from '@lingui/core/macro';
import { MCPOAuthConfig } from '@verdent/shared';
import { mcpCacheService } from '../../services/MCPCacheService';

const AUTH_KINDS_WITH_UI = new Set(['httpOAuth', 'httpStaticToken']);

interface UseMCPServerStatusViewModelOptions {
  name: string;
  enabled: boolean;
  shouldShowStatus?: boolean;
  fallbackSummary?: string;
  serverUrl?: string;
  serverConfig?: {
    headers?: Record<string, string>;
    oauth?: MCPOAuthConfig;
    scopes?: string[];
  };
}

function hasExplicitOAuthConfig(
  serverConfig?: UseMCPServerStatusViewModelOptions['serverConfig'],
): boolean {
  const oauth = serverConfig?.oauth;
  return Boolean(
    oauth?.clientId?.trim() ||
      oauth?.clientSecret?.trim() ||
      serverConfig?.scopes?.some(scope => scope.trim().length > 0),
  );
}

function isLocalMcpServerUnreachable(message?: string): boolean {
  if (!message) {
    return false;
  }

  return /ECONNREFUSED/i.test(message) && /(127\.0\.0\.1|localhost|\[::1\]|::1)/i.test(message);
}

function isLoopbackUrl(url?: string): boolean {
  if (!url) {
    return false;
  }

  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
}

function isGenericLocalConnectionError(message?: string): boolean {
  if (!message) {
    return false;
  }

  return /Connection error/i.test(message);
}

function isRemoteMcpAuthCandidateError(message?: string): boolean {
  if (!message) {
    return false;
  }

  return /SSE error: Non-200 status code \((401|403|405)\)/i.test(message);
}

function getFailedStatusSummaryMessage(
  localMcpServerUnreachable: boolean,
  cause?: string,
  rawError?: string,
): string {
  if (localMcpServerUnreachable) {
    return t`Local MCP service is not running`;
  }

  const normalizedCause = cause?.trim();
  const normalizedRawError = rawError?.trim();
  const message =
    isGenericLocalConnectionError(normalizedCause) && normalizedRawError
      ? normalizedRawError
      : normalizedCause || normalizedRawError;
  if (message) {
    return message;
  }

  return t`No tools or prompts`;
}

export function useMCPServerStatusViewModel({
  name,
  enabled,
  shouldShowStatus = true,
  fallbackSummary,
  serverUrl,
  serverConfig,
}: UseMCPServerStatusViewModelOptions) {
  const mcpStatus = shouldShowStatus ? mcpCacheService.getMCPStatus(name) : null;
  const mcpAuthState = shouldShowStatus ? mcpCacheService.getMCPAuthState(name) : null;
  const isLoadingTools = shouldShowStatus ? mcpCacheService.isLoadingTools(name) : false;
  const isAuthenticating = shouldShowStatus ? mcpCacheService.isAuthenticating(name) : false;

  const hasAuthUI = mcpAuthState?.authKind != null && AUTH_KINDS_WITH_UI.has(mcpAuthState.authKind);

  const isAuthRequirementConfirmed =
    Boolean(mcpAuthState?.supportsAuth) &&
    hasAuthUI &&
    (mcpAuthState?.status === 'authenticated' ||
      mcpAuthState?.status === 'pending' ||
      mcpAuthState?.status === 'awaiting_callback' ||
      mcpAuthState?.status === 'failed' ||
      mcpAuthState?.status === 'timed_out' ||
      (mcpAuthState?.status === 'available' &&
        (hasExplicitOAuthConfig(serverConfig) ||
          Boolean(mcpAuthState.message?.trim()) ||
          isRemoteMcpAuthCandidateError(mcpStatus?.error?.cause) ||
          isRemoteMcpAuthCandidateError(mcpStatus?.rawError))));

  const needsAuth =
    enabled &&
    shouldShowStatus &&
    Boolean(mcpAuthState?.supportsAuth) &&
    hasAuthUI &&
    isAuthRequirementConfirmed &&
    mcpAuthState?.status !== 'authenticated' &&
    mcpAuthState?.status !== 'unsupported';

  const isOAuthAuthenticated =
    enabled &&
    shouldShowStatus &&
    Boolean(mcpAuthState?.supportsAuth) &&
    hasAuthUI &&
    mcpAuthState?.status === 'authenticated';

  /**
   * 鉴权流程占用中：IPC 往返或 deeplink 后换 token（pending）。
   * 用于隐藏刷新/编辑、禁用 Logout 等；旋转动画仅用 isAuthExchangeSpinnerVisible。
   * 注意：awaiting_callback 不纳入——用户可能需要重新点击 Connect 重开浏览器授权。
   */
  const isAuthVerificationInProgress =
    shouldShowStatus && enabled && (isAuthenticating || mcpAuthState?.status === 'pending');

  /** Deeplink 回调之后换 token / verify 阶段，或与卡片 authenticating 对齐的 IPC loading */
  const isAuthExchangeSpinnerVisible =
    shouldShowStatus && enabled && (isAuthenticating || mcpAuthState?.status === 'pending');

  const isFetchingRemoteMcpTools =
    shouldShowStatus && enabled && mcpCacheService.isServerBeingProbed(name);

  const localMcpServerUnreachable =
    isLocalMcpServerUnreachable(mcpStatus?.error?.cause) ||
    isLocalMcpServerUnreachable(mcpStatus?.rawError) ||
    (isLoopbackUrl(serverUrl) &&
      (isGenericLocalConnectionError(mcpStatus?.error?.cause) ||
        isGenericLocalConnectionError(mcpStatus?.rawError)));

  const getStatusSummaryText = () => {
    if (!shouldShowStatus) {
      return fallbackSummary;
    }

    if (!enabled) {
      return t`Disabled`;
    }

    // 未鉴权时优先展示鉴权态，避免与同期的 tools 拉取 loading 文案冲突（如 Integration 详情 MCP 行）
    if (needsAuth) {
      if (mcpAuthState?.status === 'awaiting_callback') {
        return t`Complete authorization in your browser`;
      }
      if (mcpAuthState?.status === 'pending') {
        return t`Finishing authentication`;
      }
      if (mcpAuthState?.status === 'available') {
        return t`Authentication required`;
      }
      if (mcpAuthState?.status === 'failed') {
        return t`Authentication failed`;
      }
      if (mcpAuthState?.status === 'timed_out') {
        return t`Authentication timed out`;
      }
    }

    // auth 刚完成但 ts-agent 还没返回过探测结果：显示连接中，避免闪"No tools or prompts"
    // 只拦截 mcpStatus 完全为 null 的情况；failed 仍正常显示错误
    if (isOAuthAuthenticated && !mcpStatus) {
      return t`Fetching tools from server…`;
    }

    if (isFetchingRemoteMcpTools) {
      return t`Fetching tools from server…`;
    }

    if (isLoadingTools) {
      return t`Loading tools…`;
    }

    if (mcpStatus?.status === 'failed') {
      return getFailedStatusSummaryMessage(
        localMcpServerUnreachable,
        mcpStatus.error?.cause,
        mcpStatus.rawError,
      );
    }

    const allTools = Object.values(mcpStatus?.tools || {});
    const enabledCount = allTools.filter(tool => !tool.disabled).length;
    const disabledCount = allTools.filter(tool => tool.disabled).length;

    if (enabledCount === 0 && disabledCount === 0) {
      return fallbackSummary;
    }

    const enabledText = plural(enabledCount, {
      one: '# tool enabled',
      other: '# tools enabled',
    });

    if (disabledCount > 0) {
      const disabledText = plural(disabledCount, {
        one: ', # disabled',
        other: ', # disabled',
      });
      return enabledText + disabledText;
    }

    return enabledText;
  };

  const getStatusBadgeClass = () => {
    if (!enabled) return 'bg-gray-500';
    if (needsAuth) {
      if (mcpAuthState?.status === 'failed' || mcpAuthState?.status === 'timed_out') {
        return 'bg-red-500';
      }
      return 'bg-yellow-500';
    }
    if (isFetchingRemoteMcpTools) return 'bg-yellow-500';
    if (isLoadingTools) return 'bg-yellow-500';
    if (mcpStatus?.status === 'failed') return 'bg-red-500';
    if (shouldShowStatus && mcpStatus !== null) return 'bg-green-500';
    return 'bg-black-clear-25-v2';
  };

  /** 详情行等场景：鉴权待处理 / 需鉴权用黄色提示，与 taskflow warning、ChannelSelector 等一致 */
  const getStatusSummaryTextClassName = (): string => {
    if (!shouldShowStatus) {
      return 'text-black-clear-55-v2';
    }
    if (!enabled) {
      return 'text-black-clear-55-v2';
    }
    if (needsAuth) {
      const authStatus = mcpAuthState?.status;
      if (
        authStatus === 'pending' ||
        authStatus === 'awaiting_callback' ||
        authStatus === 'available'
      ) {
        return 'text-status-warning-warning-v2';
      }
      if (authStatus === 'failed' || authStatus === 'timed_out') {
        return 'text-status-error-error-v2';
      }
    }
    if (isLoadingTools) {
      return 'text-black-clear-55-v2';
    }
    if (isFetchingRemoteMcpTools) {
      return 'text-black-clear-55-v2';
    }
    const authStatus = mcpAuthState?.status;
    if (
      authStatus === 'pending' ||
      authStatus === 'awaiting_callback' ||
      authStatus === 'available'
    ) {
      return 'text-status-warning-warning-v2';
    }
    if (authStatus === 'failed' || authStatus === 'timed_out') {
      return 'text-status-error-error-v2';
    }
    if (mcpStatus?.status === 'failed') {
      return 'text-status-error-error-v2';
    }
    return 'text-black-clear-55-v2';
  };

  return {
    mcpStatus,
    mcpAuthState,
    isLoadingTools,
    isAuthenticating,
    isAuthVerificationInProgress,
    isAuthExchangeSpinnerVisible,
    needsAuth,
    isOAuthAuthenticated,
    localMcpServerUnreachable,
    statusSummaryText: getStatusSummaryText(),
    statusSummaryTextClassName: getStatusSummaryTextClassName(),
    statusBadgeClass: getStatusBadgeClass(),
    refresh: () => mcpCacheService.refreshServer(name),
    startAuth: () => mcpCacheService.startAuth(name),
    logout: () => mcpCacheService.logout(name),
  };
}
