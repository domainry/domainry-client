import { describe, expect, it } from 'vitest';

import { isRuntimeOnlyToolResultText } from '../runtimeOnlyDisplayText';
import { isAssistantViewTextEmpty, normalizeAssistantViewText } from './normalizeAssistantViewText';

describe('normalizeAssistantViewText', () => {
  it('去掉 reply tag 和 silent 标记', () => {
    expect(normalizeAssistantViewText('[[reply]] (silent)  hello world  ')).toBe('hello world');
  });

  it('默认保留末尾 block-level summary 文本', () => {
    expect(normalizeAssistantViewText('a\n<summary>x</summary>')).toBe('a\n<summary>x</summary>');
  });

  it('仅在 worker task response 语境下剥离 TaskSummary 协议块', () => {
    expect(
      normalizeAssistantViewText(
        'a\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"]}\n```\n</summary>',
        {
          source: 'manager-worker-session',
        },
      ),
    ).toBe('a');
  });

  it('保留正文里的 inline summary 文本（与 shared normalizeAssistantText 一致）', () => {
    expect(normalizeAssistantViewText('a <summary>x</summary> b')).toBe(
      'a <summary>x</summary> b',
    );
  });

  it('去掉 [Task Summary] 开头的整行（与 shared normalizeAssistantText 一致）', () => {
    expect(normalizeAssistantViewText('a\n[Task Summary] hidden\nb')).toBe('a\nb');
  });

  it('把 lesson 标签剥离成可见正文（与 shared normalizeAssistantText 一致）', () => {
    expect(normalizeAssistantViewText('a <lesson taskId="xxx">content</lesson> b')).toBe(
      'a Lesson: content b',
    );
  });

  it('silent-only 文本视为空', () => {
    expect(isAssistantViewTextEmpty('[[reply]] (silent)')).toBe(true);
  });

  it('隐藏 runtime-only assistant 补全文本', () => {
    expect(normalizeAssistantViewText('[Turn was cancelled before completion.]')).toBe('');
    expect(normalizeAssistantViewText('[System bridge after tool results]')).toBe('');
    expect(normalizeAssistantViewText('[Tool result role bridge]')).toBe('');
    expect(normalizeAssistantViewText('[Internal conversation structure repaired.]')).toBe('');
    expect(normalizeAssistantViewText('[Replay bridge after stale tool-result cleanup]')).toBe('');
    expect(
      normalizeAssistantViewText(
        '[Cancelled: user sent a new message before responding to this tool]',
      ),
    ).toBe('');
  });

  it('隐藏 ts-agent storage 中的 cancel bridge fixture', () => {
    const tsAgentCancelBridgeMessage = {
      role: 'assistant',
      content: [{ type: 'text', text: '[Turn was cancelled before completion.]' }],
      is_partial: true,
      cancel_reason: 'Cancelled by user',
      internalMessageKind: 'cancel_bridge',
    } as const;

    expect(normalizeAssistantViewText(tsAgentCancelBridgeMessage.content[0].text)).toBe('');
  });

  it('仅隐藏完整匹配的 runtime-only assistant 文本', () => {
    expect(normalizeAssistantViewText('note: [Turn was cancelled before completion.]')).toBe(
      'note: [Turn was cancelled before completion.]',
    );
  });

  it('识别 runtime-only tool result 文本', () => {
    expect(
      isRuntimeOnlyToolResultText(
        '[Cancelled: user sent a new message before responding to this tool]',
      ),
    ).toBe(true);
    expect(
      isRuntimeOnlyToolResultText(
        '[Cancelled: user stopped the current turn before this tool completed]',
      ),
    ).toBe(true);
    expect(
      isRuntimeOnlyToolResultText(
        'note: [Cancelled: user stopped the current turn before this tool completed]',
      ),
    ).toBe(false);
  });
});
