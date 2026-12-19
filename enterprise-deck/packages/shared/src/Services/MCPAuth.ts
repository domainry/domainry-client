import type { MCPServerConfig } from '../types/plugin.js';
import type { MCPAuthKind, MCPServerRuntimeProfile, MCPTransportType } from '../types/mcpAuth.js';

export function detectMCPTransport(serverConfig: MCPServerConfig): MCPTransportType {
  return serverConfig.transportType ?? (serverConfig.url ? 'http' : 'stdio');
}

export function normalizeMCPScopes(scopes?: readonly string[]): string[] {
  return [...new Set((scopes ?? []).map(scope => scope.trim()).filter(Boolean))].sort();
}

/**
 * 这里只做基于配置的启发式判断。
 * 真正的运行时 HTTP 鉴权类型需要由主进程中的 ThirdPartyAuthService
 * 结合远端 metadata / challenge 探测后再修正。
 */
export function detectMCPAuthKindFromConfig(
  serverConfig: MCPServerConfig,
  transport = detectMCPTransport(serverConfig),
): MCPAuthKind {
  if (transport !== 'stdio') {
    const hasOAuthConfig =
      Boolean(serverConfig.oauth?.clientId?.trim()) ||
      Boolean(serverConfig.oauth?.clientSecret?.trim()) ||
      normalizeMCPScopes(serverConfig.scopes).length > 0;
    if (hasOAuthConfig) return 'httpOAuth';

    const hasAuthHeader = Object.keys(serverConfig.headers ?? {}).some(
      name => name.toLowerCase() === 'authorization',
    );
    return hasAuthHeader ? 'httpStaticToken' : 'httpOAuth';
  }

  return 'none';
}

/**
 * 兼容现有调用方，保留旧名字。
 */
export function detectMCPAuthKind(
  serverConfig: MCPServerConfig,
  transport = detectMCPTransport(serverConfig),
): MCPAuthKind {
  return detectMCPAuthKindFromConfig(serverConfig, transport);
}

export function buildMCPConfigSignature(serverConfig: MCPServerConfig): string {
  return JSON.stringify({
    url: serverConfig.url ?? null,
    headers: serverConfig.headers ?? null,
    command: serverConfig.command ?? null,
    args: serverConfig.args ?? null,
    env: serverConfig.env ?? null,
    enabled: serverConfig.enabled ?? true,
    scopes: normalizeMCPScopes(serverConfig.scopes),
  });
}

export function createMCPServerRuntimeProfile(
  serverName: string,
  serverConfig: MCPServerConfig,
): MCPServerRuntimeProfile {
  const transport = detectMCPTransport(serverConfig);
  const authKind = detectMCPAuthKindFromConfig(serverConfig, transport);

  return {
    serverName,
    configSignature: buildMCPConfigSignature(serverConfig),
    transport,
    authKind,
    supportsAuth: authKind === 'httpOAuth' || authKind === 'httpStaticToken',
  };
}
