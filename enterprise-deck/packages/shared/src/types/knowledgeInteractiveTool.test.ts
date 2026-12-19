import { describe, expect, it } from 'vitest';
import { INTERACTIVE_TOOL_NAMES, isInteractiveToolName } from './tool.js';

describe('Knowledge interactive tool policy', () => {
  it('keeps apply visible while its self-managed confirmation is pending', () => {
    expect(INTERACTIVE_TOOL_NAMES).toContain('knowledge_apply_edit');
    expect(INTERACTIVE_TOOL_NAMES).toContain('knowledge_write_document');
    expect(isInteractiveToolName('knowledge_apply_edit')).toBe(true);
    expect(isInteractiveToolName('knowledge_write_document')).toBe(true);
    expect(isInteractiveToolName('knowledge_read_reference')).toBe(false);
    expect(isInteractiveToolName('knowledge_propose_edit')).toBe(false);
  });
});
