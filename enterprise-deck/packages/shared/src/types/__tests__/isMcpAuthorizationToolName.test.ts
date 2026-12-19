import { describe, it, expect } from 'vitest';
import {
  MCP_AUTHORIZATION_TOOL_NAME_SET,
  MCP_AUTHORIZATION_TOOL_NAMES,
  isMcpAuthorizationToolName,
} from '../tool.js';

const retiredPluginMcpAuthorizationToolName = [
  'plugin',
  'mcp',
  'authorization',
  'tool',
].join('_');

/**
 * 目的：保证"MCP 授权工具"判定只识别仍受支持的通用 tool name，
 * 且不会把已退役名或无关工具误判进来。
 */
describe('isMcpAuthorizationToolName', () => {
  it('识别 py-agent legacy 名字 mcp_authorization_tool', () => {
    expect(isMcpAuthorizationToolName('mcp_authorization_tool')).toBe(true);
  });

  it('不再识别已退役的 plugin MCP 授权工具名', () => {
    expect(isMcpAuthorizationToolName(retiredPluginMcpAuthorizationToolName)).toBe(false);
  });

  it('对非 MCP 授权工具返回 false', () => {
    expect(isMcpAuthorizationToolName('submit_plan')).toBe(false);
    // 普通 mcp_* server 工具不应被判成授权工具
    expect(isMcpAuthorizationToolName('mcp_linear_getIssues')).toBe(false);
    expect(isMcpAuthorizationToolName('mcp_stripe_retrieve_balance')).toBe(false);
  });

  it('对 null / undefined / 空串返回 false', () => {
    expect(isMcpAuthorizationToolName(null)).toBe(false);
    expect(isMcpAuthorizationToolName(undefined)).toBe(false);
    expect(isMcpAuthorizationToolName('')).toBe(false);
  });

  it('常量集合与 readonly set 一致', () => {
    expect(MCP_AUTHORIZATION_TOOL_NAMES).toEqual(['mcp_authorization_tool']);
    expect(MCP_AUTHORIZATION_TOOL_NAME_SET.size).toBe(1);
    expect(MCP_AUTHORIZATION_TOOL_NAME_SET.has('mcp_authorization_tool')).toBe(true);
    expect(MCP_AUTHORIZATION_TOOL_NAME_SET.has(retiredPluginMcpAuthorizationToolName)).toBe(false);
  });
});
