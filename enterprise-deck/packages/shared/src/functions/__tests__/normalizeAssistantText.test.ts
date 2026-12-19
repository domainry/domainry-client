import { describe, it, expect } from 'vitest';
import { parseReplyTag } from '../parseReplyTag.js';
import {
  isRuntimeOnlyToolResultText,
  isSilentAssistantText,
  normalizeAssistantDisplayText,
  normalizeAssistantText,
  normalizeManagerTaskResponseText,
  stripTaskSummaryProtocol,
  stripTrailingTaskSummaryProtocol,
} from '../normalizeAssistantText.js';

describe('parseReplyTag', () => {
  it('detects [[reply]] tag', () => {
    const result = parseReplyTag('[[reply]]Hello');
    expect(result.hasReplyTag).toBe(true);
    expect(result.strippedText).toBe('Hello');
  });

  it('is case-insensitive', () => {
    const result = parseReplyTag('[[REPLY]]Hello');
    expect(result.hasReplyTag).toBe(true);
    expect(result.strippedText).toBe('Hello');
  });

  it('handles whitespace inside brackets', () => {
    const result = parseReplyTag('[[ reply ]]Hello');
    expect(result.hasReplyTag).toBe(true);
    expect(result.strippedText).toBe('Hello');
  });

  it('strips leading whitespace after removing tag', () => {
    const result = parseReplyTag('[[reply]]  Hello world');
    expect(result.strippedText).toBe('Hello world');
  });

  it('handles tag in middle of text', () => {
    const result = parseReplyTag('Before [[reply]] After');
    expect(result.hasReplyTag).toBe(true);
    expect(result.strippedText).toBe('Before  After');
  });

  it('preserves reply tags inside inline and fenced code', () => {
    const text = [
      'Use `[[reply]]` literally.',
      '```txt',
      '[[reply]] in a code fence',
      '```',
    ].join('\n');

    expect(parseReplyTag(text)).toEqual({
      hasReplyTag: false,
      strippedText: text,
    });
  });

  it('returns unchanged text when no tag', () => {
    const result = parseReplyTag('Hello world');
    expect(result.hasReplyTag).toBe(false);
    expect(result.strippedText).toBe('Hello world');
  });

  it('handles empty string', () => {
    const result = parseReplyTag('');
    expect(result.hasReplyTag).toBe(false);
    expect(result.strippedText).toBe('');
  });
});

describe('normalizeAssistantText', () => {
  it('strips reply tag', () => {
    expect(normalizeAssistantText('[[reply]]Hello')).toBe('Hello');
  });

  it('strips (silent) tag', () => {
    expect(normalizeAssistantText('Hello (silent)')).toBe('Hello');
  });

  it('strips ONLY: NO_REPLY', () => {
    expect(normalizeAssistantText('ONLY: NO_REPLY')).toBe('');
  });

  it('strips all tags and trims', () => {
    expect(normalizeAssistantText('[[reply]] (silent) ONLY: NO_REPLY ')).toBe('');
  });

  it('preserves normal text', () => {
    expect(normalizeAssistantText('Hello world')).toBe('Hello world');
  });

  it('preserves pure <summary> blocks in generic assistant text', () => {
    expect(normalizeAssistantText('<summary>hidden</summary>')).toBe(
      '<summary>hidden</summary>',
    );
  });

  it('preserves pure <summary> blocks with attributes in generic assistant text', () => {
    expect(normalizeAssistantText('<summary type="json">{"a":1}</summary>')).toBe(
      '<summary type="json">{"a":1}</summary>',
    );
  });

  it('preserves trailing block-level <summary> blocks in generic assistant text', () => {
    expect(normalizeAssistantText('visible\n\n<summary>hidden</summary>')).toBe(
      'visible\n\n<summary>hidden</summary>',
    );
  });

  it('preserves trailing indented block-level <summary> blocks in generic assistant text', () => {
    expect(normalizeAssistantText('visible\n  <summary>hidden</summary>')).toBe(
      'visible\n  <summary>hidden</summary>',
    );
  });

  it('preserves trailing fenced JSON <summary> blocks in generic assistant text', () => {
    expect(
      normalizeAssistantText('visible\n<summary>\n```json\n{"x":1}\n```\n</summary>'),
    ).toBe('visible\n<summary>\n```json\n{"x":1}\n```\n</summary>');
  });

  it('preserves repeated trailing <summary> blocks in generic assistant text', () => {
    expect(normalizeAssistantText('Body.\n<summary>a</summary>\n<summary>b</summary>')).toBe(
      'Body.\n<summary>a</summary>\n<summary>b</summary>',
    );
  });

  it('preserves trailing content after a block-level unclosed <summary> opening tag in generic assistant text', () => {
    expect(normalizeAssistantText('visible\n<summary>hidden while streaming')).toBe(
      'visible\n<summary>hidden while streaming',
    );
  });

  it('preserves trailing content after an attributed block-level unclosed <summary> opening tag in generic assistant text', () => {
    expect(normalizeAssistantText('visible\n<summary type="json">{"a":1}')).toBe(
      'visible\n<summary type="json">{"a":1}',
    );
  });

  it('preserves case-insensitive exact <summary> blocks in generic assistant text', () => {
    expect(normalizeAssistantText('visible\n<SUMMARY>hidden</SUMMARY>')).toBe(
      'visible\n<SUMMARY>hidden</SUMMARY>',
    );
  });

  it('preserves inline closed <summary> text', () => {
    expect(normalizeAssistantText('before <summary>hidden</summary> after')).toBe(
      'before <summary>hidden</summary> after',
    );
  });

  it('preserves inline unclosed <summary> text', () => {
    expect(normalizeAssistantText('visible <summary>hidden while streaming')).toBe(
      'visible <summary>hidden while streaming',
    );
  });

  it('preserves production trace inline <summary> marker text', () => {
    expect(normalizeAssistantText('summary 以 <summary>## Conversation Facts... 开头')).toBe(
      'summary 以 <summary>## Conversation Facts... 开头',
    );
  });

  it('preserves markdown table cells containing <summary>', () => {
    const table = '| 字段 | 值 |\n| - | - |\n| marker | <summary>## Facts |';
    expect(normalizeAssistantText(table)).toBe(table);
  });

  it('preserves markdown list items containing <summary>', () => {
    expect(normalizeAssistantText('- tag: <summary>abc</summary>')).toBe(
      '- tag: <summary>abc</summary>',
    );
  });

  it('preserves inline code containing <summary>', () => {
    expect(normalizeAssistantText('`const x = "<summary>"`')).toBe('`const x = "<summary>"`');
  });

  it('preserves fenced code containing <summary>', () => {
    const code = '```ts\nconst x = "<summary>hidden</summary>";\n```';
    expect(normalizeAssistantText(code)).toBe(code);
  });

  it('preserves details summary markup', () => {
    const details = '<details><summary>Click</summary>\nBody\n</details>';
    expect(normalizeAssistantText(details)).toBe(details);
  });

  it('preserves summary-offloaded blocks', () => {
    const offloaded = '<summary-offloaded>read this file</summary-offloaded>';
    expect(normalizeAssistantText(offloaded)).toBe(offloaded);
  });

  it('preserves non-summary tag names that start with summary', () => {
    expect(normalizeAssistantText('<summary-extra>a</summary-extra>')).toBe(
      '<summary-extra>a</summary-extra>',
    );
    expect(normalizeAssistantText('<summary_x>a</summary_x>')).toBe('<summary_x>a</summary_x>');
    expect(normalizeAssistantText('<summarySomething>a</summarySomething>')).toBe(
      '<summarySomething>a</summarySomething>',
    );
  });

  it('preserves closing-only summary text', () => {
    expect(normalizeAssistantText('visible </summary>')).toBe('visible </summary>');
  });

  it('strips whole lines that start with [Task Summary]', () => {
    expect(normalizeAssistantText('before\n[Task Summary] hidden details\nafter')).toBe(
      'before\nafter',
    );
  });

  it('keeps [Task Summary] text that is not at the start of a line', () => {
    expect(normalizeAssistantText('before [Task Summary] stays visible')).toBe(
      'before [Task Summary] stays visible',
    );
  });

  it('unwraps <lesson> blocks into lesson-prefixed visible text', () => {
    expect(normalizeAssistantText('before <lesson taskId="xxx">content</lesson> after')).toBe(
      'before Lesson: content after',
    );
  });

  it('unwraps <lesson> blocks when opening tag has changing attributes', () => {
    expect(normalizeAssistantText('x <lesson foo="1" bar="2">y</lesson> z')).toBe('x Lesson: y z');
  });

  it('keeps lesson content visible while streaming when </lesson> has not arrived yet', () => {
    expect(normalizeAssistantText('visible <lesson taskId="1">partial content')).toBe(
      'visible Lesson: partial content',
    );
  });

  it('preserves protocol examples inside Markdown code regions', () => {
    const text = [
      'Outside <summary>hidden</summary>',
      '`<lesson>inline</lesson> (silent) ONLY: NO_REPLY`',
      '~~~txt',
      '[Task Summary] keep this example',
      '<summary>keep fenced</summary>',
      '[[reply]]',
      '~~~',
    ].join('\n');

    expect(normalizeAssistantText(text)).toBe(
      [
        'Outside <summary>hidden</summary>',
        '`<lesson>inline</lesson> (silent) ONLY: NO_REPLY`',
        '~~~txt',
        '[Task Summary] keep this example',
        '<summary>keep fenced</summary>',
        '[[reply]]',
        '~~~',
      ].join('\n'),
    );
  });
});

describe('stripTrailingTaskSummaryProtocol', () => {
  it('strips trailing TaskSummary JSON protocol blocks', () => {
    expect(
      stripTrailingTaskSummaryProtocol(
        'visible\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"]}\n```\n</summary>',
      ),
    ).toBe('visible');
  });

  it('strips malformed trailing fenced TaskSummary protocol blocks by strong fields', () => {
    expect(
      stripTrailingTaskSummaryProtocol(
        'visible\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"]\n```\n</summary>',
      ),
    ).toBe('visible');
  });

  it('strips streaming trailing TaskSummary protocol prefixes', () => {
    expect(stripTrailingTaskSummaryProtocol('visible\n<summary>\n```json\n{"status"')).toBe(
      'visible',
    );
    expect(stripTrailingTaskSummaryProtocol('visible\n<summary>{"status":"completed"')).toBe(
      'visible',
    );
  });

  it('strips pure legacy summary blocks only through the protocol helper', () => {
    expect(stripTrailingTaskSummaryProtocol('<summary>hidden</summary>')).toBe('');
    expect(stripTrailingTaskSummaryProtocol('<summary>hidden</summary>\nvisible')).toBe(
      '<summary>hidden</summary>\nvisible',
    );
  });

  it('keeps non-TaskSummary trailing JSON blocks', () => {
    const text = 'visible\n<summary>\n```json\n{"x":1}\n```\n</summary>';
    expect(stripTrailingTaskSummaryProtocol(text)).toBe(text);

    const singleProtocolField = 'visible\n<summary>\n```json\n{"status":"active"}\n```\n</summary>';
    expect(stripTrailingTaskSummaryProtocol(singleProtocolField)).toBe(singleProtocolField);
  });

  it('keeps non-trailing TaskSummary protocol blocks by default', () => {
    const text =
      'Worker 回传结果如下：\n\n任务完成。\n\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"],"evidence":["done"]}\n```\n</summary>\n\n三部分内容均已原样回传。';
    expect(stripTrailingTaskSummaryProtocol(text)).toBe(text);
  });

  it('strips non-trailing TaskSummary protocol blocks only when explicitly enabled', () => {
    expect(
      stripTaskSummaryProtocol(
        'Worker 回传结果如下：\n\n任务完成。\n\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"],"evidence":["done"]}\n```\n</summary>\n\n三部分内容均已原样回传。',
        { stripNonTrailingProtocol: true },
      ),
    ).toBe('Worker 回传结果如下：\n\n任务完成。\n\n\n\n三部分内容均已原样回传。');
  });

  it('keeps non-trailing non-TaskSummary summary blocks', () => {
    const text = 'visible\n<summary>plain html summary</summary>\nafter';
    expect(stripTrailingTaskSummaryProtocol(text)).toBe(text);
  });

  it('keeps explanatory and code-like summary text', () => {
    const unclosedFence = 'visible\n```text\ncode\n<summary>hidden</summary>';
    expect(stripTrailingTaskSummaryProtocol(unclosedFence)).toBe(unclosedFence);

    const unclosedProtocolFence =
      'visible\n```text\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"]}\n```\n</summary>';
    expect(stripTrailingTaskSummaryProtocol(unclosedProtocolFence)).toBe('visible\n```text');

    const closedProtocolFence =
      'visible\n```md\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"]}\n```\n</summary>\n```';
    expect(stripTrailingTaskSummaryProtocol(closedProtocolFence)).toBe(closedProtocolFence);

    const detailsExample = 'visible\n```html\n<details>\n```\n<summary>plain</summary>';
    expect(stripTrailingTaskSummaryProtocol(detailsExample)).toBe(detailsExample);

    const indentedCode = 'Example:\n    <summary>literal</summary>';
    expect(stripTrailingTaskSummaryProtocol(indentedCode)).toBe(indentedCode);
  });
});

describe('normalizeManagerTaskResponseText', () => {
  const taskSummary =
    'visible\n<summary>\n```json\n{"status":"completed","artifacts":{"Files":["/tmp/a"]}}\n```\n</summary>';

  it('strips only explicit Manager worker sessions', () => {
    expect(
      normalizeManagerTaskResponseText(taskSummary, {
        source: 'manager-worker-session',
      }),
    ).toBe('visible');
  });

  it('strips task notifications only when a task response is present', () => {
    expect(
      normalizeManagerTaskResponseText(taskSummary, {
        source: 'task-notification',
        isTaskNotification: true,
        hasTaskResponse: true,
      }),
    ).toBe('visible');

    expect(
      normalizeManagerTaskResponseText(taskSummary, {
        source: 'task-notification',
        isTaskNotification: true,
        hasTaskResponse: false,
      }),
    ).toBe(taskSummary);
  });

  it('always strips gateway notification replies', () => {
    expect(
      normalizeManagerTaskResponseText(taskSummary, { source: 'gateway-notification-reply' }),
    ).toBe('visible');
  });

  it('strips Manager echo of a task notification response even when protocol is not trailing', () => {
    const echo =
      'Worker 回传结果如下：\n\n任务完成。\n\n```html\n<details>\n  <summary>展开详情</summary>\n</details>\n```\n\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"],"evidence":["done"]}\n```\n</summary>\n\n三部分内容均已原样回传。';

    expect(
      normalizeManagerTaskResponseText(echo, {
        source: 'task-notification',
        isTaskNotification: true,
        hasTaskResponse: true,
      }),
    ).toBe(
      'Worker 回传结果如下：\n\n任务完成。\n\n```html\n<details>\n  <summary>展开详情</summary>\n</details>\n```\n\n\n\n三部分内容均已原样回传。',
    );

    expect(
      normalizeManagerTaskResponseText(echo, {
        source: 'manager-worker-session',
      }),
    ).toBe(echo);
  });

  it('strips Gateway notification replies even when protocol is not trailing', () => {
    const text =
      'Worker 回传结果如下：\n\n任务完成。\n\n<summary>\n```json\n{"status":"completed","files":["/tmp/a"],"evidence":["done"]}\n```\n</summary>\n\n三部分内容均已原样回传。';

    expect(
      normalizeManagerTaskResponseText(text, {
        source: 'gateway-notification-reply',
      }),
    ).toBe('Worker 回传结果如下：\n\n任务完成。\n\n\n\n三部分内容均已原样回传。');
  });
});

describe('isSilentAssistantText', () => {
  it('returns true for (silent) only', () => {
    expect(isSilentAssistantText('(silent)')).toBe(true);
  });

  it('returns true for (silent) with whitespace', () => {
    expect(isSilentAssistantText('  (silent)  ')).toBe(true);
  });

  it('returns true for ONLY: NO_REPLY', () => {
    expect(isSilentAssistantText('ONLY: NO_REPLY')).toBe(true);
  });

  it('returns true for [[reply]](silent)', () => {
    expect(isSilentAssistantText('[[reply]](silent)')).toBe(true);
  });

  it('returns false for text with (silent)', () => {
    expect(isSilentAssistantText('Hello (silent) world')).toBe(false);
  });

  it('returns false for normal text', () => {
    expect(isSilentAssistantText('Hello world')).toBe(false);
  });

  it('does not treat silent directives inside code as control text', () => {
    expect(isSilentAssistantText('`(silent)`')).toBe(false);
    expect(isSilentAssistantText('```\nONLY: NO_REPLY\n```')).toBe(false);
  });
});

describe('normalizeAssistantDisplayText', () => {
  it('hides runtime-only assistant text', () => {
    expect(normalizeAssistantDisplayText('[Turn was cancelled before completion.]')).toBe('');
    expect(normalizeAssistantDisplayText('[System bridge after tool results]')).toBe('');
    expect(normalizeAssistantDisplayText('[Tool result role bridge]')).toBe('');
    expect(normalizeAssistantDisplayText('[Internal conversation structure repaired.]')).toBe('');
    expect(normalizeAssistantDisplayText('[Replay bridge after stale tool-result cleanup]')).toBe(
      '',
    );
    expect(
      normalizeAssistantDisplayText(
        '[Cancelled: user sent a new message before responding to this tool]',
      ),
    ).toBe('');
  });

  it('keeps partial runtime-only text visible', () => {
    expect(normalizeAssistantDisplayText('note: [Turn was cancelled before completion.]')).toBe(
      'note: [Turn was cancelled before completion.]',
    );
  });

  it('detects runtime-only tool result text', () => {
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
