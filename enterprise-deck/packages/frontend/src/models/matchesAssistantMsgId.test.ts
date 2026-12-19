import { describe, expect, it } from 'vitest';

import { matchesAssistantMsgId } from './TopicStore';

describe('matchesAssistantMsgId', () => {
  it('returns true when both sides are absent', () => {
    expect(matchesAssistantMsgId(undefined, undefined)).toBe(true);
    expect(matchesAssistantMsgId(null, undefined)).toBe(true);
    expect(matchesAssistantMsgId(undefined, null)).toBe(true);
  });

  it('returns false when expected is absent but turn has a value (legacy thread scoped to a block must not bleed into root thread)', () => {
    expect(matchesAssistantMsgId('agent-100', undefined)).toBe(false);
    expect(matchesAssistantMsgId('text_abc', undefined)).toBe(false);
  });

  it('returns true when ids match exactly', () => {
    expect(matchesAssistantMsgId('agent-100', 'agent-100')).toBe(true);
    expect(matchesAssistantMsgId('agent-100-0', 'agent-100-0')).toBe(true);
  });

  it('returns true when expected is provided and turn id is missing (data persisted before the field existed)', () => {
    expect(matchesAssistantMsgId(undefined, 'agent-100')).toBe(true);
    expect(matchesAssistantMsgId(null, 'agent-100')).toBe(true);
  });

  it('tolerates legacy non-stable persisted ids by falling back to parentMsgId-only matching', () => {
    // Drift case: turn was persisted with the raw upstream content-block id
    // (e.g. `text_06686b45412e7b77`) before the stable-id rebuild fix landed.
    // After the fix, the rebuilt id on history reload becomes `agent-{dbMsgId}`.
    // The two strings will never be equal but they refer to the same block.
    expect(matchesAssistantMsgId('text_06686b45412e7b77', 'agent-130802')).toBe(true);
    expect(matchesAssistantMsgId('text_abc', 'agent-100-0')).toBe(true);
  });

  it('rejects mismatched stable ids (different assistant blocks within the same turn)', () => {
    expect(matchesAssistantMsgId('agent-100-0', 'agent-100-1')).toBe(false);
    expect(matchesAssistantMsgId('agent-100', 'agent-101')).toBe(false);
  });
});
