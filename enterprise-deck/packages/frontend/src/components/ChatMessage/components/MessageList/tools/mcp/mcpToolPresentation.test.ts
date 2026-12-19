import { describe, expect, it } from 'vitest';
import { getMcpToolPresentation } from './mcpToolPresentation';

describe('getMcpToolPresentation', () => {
  it('turns a technical MCP name into a human-readable completed action', () => {
    const presentation = getMcpToolPresentation(
      'mcp_linear_list_issues',
      JSON.stringify({ message: 'Found 3 issues.' }),
      false,
    );

    expect(presentation).toEqual({
      label: 'Listed issues from Linear',
      resultText: 'Found 3 issues.',
    });
  });

  it('explains a connection failure without exposing the raw MCP invocation', () => {
    const presentation = getMcpToolPresentation(
      'mcp_TalkToFigma_get_document_info',
      'Error getting document info: Not connected to Figma. Attempting to connect...',
      false,
    );

    expect(presentation).toEqual({
      label: 'Couldn’t read document info from Talk To Figma',
      resultText:
        'Figma isn’t connected, so document info couldn’t be read. Verdent tried to connect automatically.',
    });
    expect(presentation.label).not.toContain('get_document_info');
    expect(presentation.resultText).not.toContain('Error getting');
  });

  it('extracts text from MCP content blocks', () => {
    const presentation = getMcpToolPresentation(
      'mcp_figma_read_selection',
      {
        content: [
          { type: 'text', text: 'Selected frame: Checkout' },
          { type: 'image', data: 'ignored' },
        ],
      },
      false,
    );

    expect(presentation.resultText).toBe('Selected frame: Checkout');
  });
});
