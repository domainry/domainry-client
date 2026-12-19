import { describe, expect, it } from 'vitest';

import {
  getToolInvokePresentation,
  getToolSearchScope,
  isDynamicToolInvokeName,
  readToolInvokeTarget,
} from './dynamicToolPresentation';

describe('getToolSearchScope', () => {
  it.each([
    [{ sources: ['composio'] }, 'plugin'],
    [{ sources: ['mcp'] }, 'mcp'],
    [{ sources: ['composio', 'mcp'] }, 'all'],
    [{ sources: ['mcp', 'mcp'] }, 'all'],
    [{}, 'all'],
    [null, 'all'],
    [{ sources: 'mcp' }, 'all'],
    [{ sources: ['unknown'] }, 'all'],
  ] as const)('maps %j to %s', (input, expected) => {
    expect(getToolSearchScope(input)).toBe(expected);
  });
});

describe('readToolInvokeTarget', () => {
  it.each([
    [{ tool_name: 'composio_notion_notion_fetch_all_block_contents' }, 'composio_notion_notion_fetch_all_block_contents'],
    [{ tool_name: '  mcp_linear_list_issues  ' }, 'mcp_linear_list_issues'],
    [{ tool_name: '' }, null],
    [{ tool_name: 42 }, null],
    [null, null],
  ] as const)('reads a valid target from %j', (input, expected) => {
    expect(readToolInvokeTarget(input)).toBe(expected);
  });
});

describe('isDynamicToolInvokeName', () => {
  it.each([
    ['tool_invoke', true],
    ['composio_notion_notion_fetch_all_block_contents', true],
    ['mcp_linear_list_issues', false],
    ['bash', false],
  ] as const)('classifies %s as %s', (toolName, expected) => {
    expect(isDynamicToolInvokeName(toolName)).toBe(expected);
  });
});

describe('getToolInvokePresentation', () => {
  const catalog = [
    {
      toolkitSlug: 'notion',
      displayName: 'Notion',
    },
    {
      toolkitSlug: 'google-calendar',
      displayName: 'Google Calendar',
    },
    {
      toolkitSlug: 'google-calendar-admin',
      displayName: 'Google Calendar Admin',
    },
  ];

  it('formats a catalog-resolved Composio target and removes the repeated toolkit segment', () => {
    expect(
      getToolInvokePresentation(
        'composio_notion_notion_fetch_all_block_contents',
        catalog,
      ),
    ).toEqual({
      source: 'plugin',
      label: 'Notion · Fetch all block contents',
      plugin: catalog[0],
    });
  });

  it('normalizes toolkit slugs and chooses the longest matching catalog entry', () => {
    expect(
      getToolInvokePresentation(
        'composio_google_calendar_admin_google_calendar_admin_list_users',
        catalog,
      ),
    ).toEqual({
      source: 'plugin',
      label: 'Google Calendar Admin · List users',
      plugin: catalog[2],
    });
  });

  it('formats an MCP canonical target without requiring source metadata', () => {
    expect(getToolInvokePresentation('mcp_linear_list_issues', catalog)).toEqual({
      source: 'mcp',
      label: 'Linear list issues',
      plugin: null,
    });
  });

  it('falls back to a readable unknown Composio target', () => {
    expect(getToolInvokePresentation('composio_unknown_send_message', catalog)).toEqual({
      source: 'plugin',
      label: 'Unknown send message',
      plugin: null,
    });
  });

  it('preserves an unreadable target instead of inventing a display name', () => {
    expect(getToolInvokePresentation('custom-tool', catalog)).toEqual({
      source: 'unknown',
      label: 'custom-tool',
      plugin: null,
    });
  });
});
