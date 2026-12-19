import { describe, expect, it } from 'vitest';

import { isManagerCommand, parseAllTaskCreates } from './parseManagerCommand';

describe('parseManagerCommand', () => {
  it('does not treat removed show-card commands as manager commands', () => {
    expect(isManagerCommand('verdent-manager ui show-card --type memory-onboarding')).toBe(false);
    expect(isManagerCommand('verdent-manager ui show-card --type prompt-recommendation')).toBe(
      false,
    );
  });
});

describe('parseAllTaskCreates', () => {
  it('只接受 JSON stdout 里的成功 taskId', () => {
    const results = parseAllTaskCreates(
      'verdent-manager task create --name "Task A"',
      '{"success":true,"taskId":"task-a","queued":false}',
    );

    expect(results).toEqual([{ taskId: 'task-a' }]);
  });

  it('忽略 usage 等非 JSON 文本输出', () => {
    const results = parseAllTaskCreates(
      'verdent-manager task create --name "Task A"',
      'Usage:\n  verdent-manager task create --name <name>',
    );

    expect(results).toEqual([]);
  });

  it('忽略没有 success true 的 JSON 输出', () => {
    const results = parseAllTaskCreates(
      'verdent-manager task create --name "Task A"',
      '{"success":false,"taskId":"task-a","error":"failed"}',
    );

    expect(results).toEqual([]);
  });
});
