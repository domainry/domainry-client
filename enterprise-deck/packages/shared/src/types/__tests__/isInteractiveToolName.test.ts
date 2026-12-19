import { describe, expect, it } from 'vitest';
import {
  INTERACTIVE_TOOL_NAMES,
  isInteractiveToolName,
} from '../tool.js';

/**
 * 目的：交互工具判定作为单一数据源，必须覆盖所有需要用户反馈/授权才能继续 turn 的工具，
 * 避免折叠逻辑 / deferred-trace 在 agent_pending 后把交互卡片折叠、用户看不到入口。
 */
describe('isInteractiveToolName', () => {
  const retiredPluginMcpAuthorizationToolName = [
    'plugin',
    'mcp',
    'authorization',
    'tool',
  ].join('_');

  it('识别全部交互工具', () => {
    expect(isInteractiveToolName('submit_plan')).toBe(true);
    expect(isInteractiveToolName('clarification_tool')).toBe(true);
    expect(isInteractiveToolName('ask_for_plan_details')).toBe(true);
    expect(isInteractiveToolName('submit_code_review')).toBe(true);
    expect(isInteractiveToolName('ask_user_confirmation')).toBe(true);
    expect(isInteractiveToolName('supabase_execute_sql')).toBe(true);
    expect(isInteractiveToolName('supabase_migration')).toBe(true);
    expect(isInteractiveToolName('exit_plan_mode')).toBe(true);
  });

  it('只识别仍受支持的 MCP 授权工具名', () => {
    expect(isInteractiveToolName('mcp_authorization_tool')).toBe(true);
    expect(isInteractiveToolName(retiredPluginMcpAuthorizationToolName)).toBe(false);
  });

  it('对普通工具与 mcp_* server 工具返回 false', () => {
    expect(isInteractiveToolName('file_write')).toBe(false);
    expect(isInteractiveToolName('todo_update')).toBe(false);
    expect(isInteractiveToolName('mcp_linear_getIssues')).toBe(false);
  });

  it('对 null / undefined / 空串返回 false', () => {
    expect(isInteractiveToolName(null)).toBe(false);
    expect(isInteractiveToolName(undefined)).toBe(false);
    expect(isInteractiveToolName('')).toBe(false);
  });

  it('常量集合枚举非 MCP 交互工具', () => {
    expect(INTERACTIVE_TOOL_NAMES).toEqual([
      'submit_plan',
      'clarification_tool',
      'ask_for_plan_details',
      'submit_code_review',
      'ask_user_confirmation',
      'supabase_execute_sql',
      'supabase_migration',
      'exit_plan_mode',
    ]);
  });
});
