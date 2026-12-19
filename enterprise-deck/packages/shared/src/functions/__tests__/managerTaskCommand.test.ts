import { describe, expect, it } from 'vitest';
import {
  isManagerCommand,
  parseAllTaskCreates,
  parseManagerTaskCommandReferences,
  parseReferencedTaskId,
} from '../managerTaskCommand';

describe('managerTaskCommand', () => {
  it('does not treat removed show-card commands as manager commands', () => {
    expect(isManagerCommand('verdent-manager ui show-card --type memory-onboarding')).toBe(false);
    expect(isManagerCommand('verdent-manager ui show-card --type prompt-recommendation')).toBe(
      false,
    );
  });

  it('parses successful task create JSON stdout', () => {
    const results = parseAllTaskCreates(
      'verdent-manager task create --name "Task A"',
      '{"success":true,"taskId":"task-a","queued":false}',
    );

    expect(results).toEqual([{ taskId: 'task-a' }]);
  });

  it('keeps cloud task create source metadata from JSON stdout', () => {
    const results = parseAllTaskCreates(
      'verdent-manager task create --project-id 42 --message "Task A"',
      '{"success":true,"taskId":"task-a","taskSource":"cloud","projectSource":"cloud","projectId":42}',
    );

    expect(results).toEqual([
      {
        taskId: 'task-a',
        taskSource: 'cloud',
        projectSource: 'cloud',
        projectId: 42,
      },
    ]);
  });

  it('ignores usage and failed JSON output for task create', () => {
    expect(
      parseAllTaskCreates(
        'verdent-manager task create --name "Task A"',
        'Usage:\n  verdent-manager task create --name <name>',
      ),
    ).toEqual([]);
    expect(
      parseAllTaskCreates(
        'verdent-manager task create --name "Task A"',
        '{"success":false,"taskId":"task-a","error":"failed"}',
      ),
    ).toEqual([]);
  });

  it('parses task references from manager follow-up commands', () => {
    expect(parseReferencedTaskId('verdent-manager message send --task-id task-a --message hi')).toBe(
      'task-a',
    );
    expect(parseReferencedTaskId('verdent-manager task wait --task-id "task-b"')).toBe('task-b');
    expect(parseReferencedTaskId("verdent-manager task stop --task-id 'task-c'")).toBe('task-c');
    expect(
      parseReferencedTaskId(
        'verdent-manager message control --task-id task-d --action-type submit_plan --data "{}"',
      ),
    ).toBe('task-d');
  });

  it('returns task card references for create and referenced commands', () => {
    expect(
      parseManagerTaskCommandReferences(
        'verdent-manager task create --name "Task A"',
        '{"success":true,"taskId":"task-a"}',
      ),
    ).toEqual([{ taskId: 'task-a', kind: 'created' }]);

    expect(
      parseManagerTaskCommandReferences(
        'verdent-manager message control --task-id task-b --action-type submit_clarify',
        undefined,
      ),
    ).toEqual([{ taskId: 'task-b', kind: 'referenced' }]);
  });
});
