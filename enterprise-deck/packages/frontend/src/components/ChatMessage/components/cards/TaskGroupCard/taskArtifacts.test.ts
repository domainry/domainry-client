import { describe, expect, it } from 'vitest';

import { collectTaskCardArtifacts } from './taskArtifacts';

function createBashToolCall(id: string, command: string, toolResult?: string) {
  return {
    type: 'toolCall',
    id,
    toolName: 'bash',
    toolInput: { command },
    toolResult,
  };
}

describe('collectTaskCardArtifacts', () => {
  it('按工具调用顺序收集 create 和 reference artifact', () => {
    const artifacts = collectTaskCardArtifacts(
      [
        createBashToolCall(
          'msg-1',
          'verdent-manager task create --name "Task A"',
          '{"success":true,"taskId":"task-a"}',
        ),
        createBashToolCall('msg-2', 'verdent-manager message send --task-id task-b --message "hi"'),
        createBashToolCall('msg-3', 'verdent-manager task wait --task-id task-c'),
      ],
      {
        resolveTaskSnapshot: taskId => ({
          taskId,
          title: taskId,
          projectName: 'Demo',
          projectPath: '/demo',
          status: 'pending',
        }),
        viewScope: 'main',
      },
    );

    expect(artifacts.map(item => [item.taskId, item.kind, item.order])).toEqual([
      ['task-a', 'created', 0],
      ['task-b', 'referenced', 1],
      ['task-c', 'referenced', 2],
    ]);
  });

  it('同一 turn 多次引用同一 task 时只保留一张卡', () => {
    const artifacts = collectTaskCardArtifacts(
      [
        createBashToolCall('msg-1', 'verdent-manager message send --task-id task-a --message "1"'),
        createBashToolCall('msg-2', 'verdent-manager task stop --task-id task-a'),
        createBashToolCall('msg-3', 'verdent-manager task wait --task-id task-a'),
        createBashToolCall(
          'msg-4',
          'verdent-manager message control --task-id task-a --action-type submit_plan',
        ),
      ],
      {
        resolveTaskSnapshot: () => null,
        viewScope: 'channel',
      },
    );

    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]).toEqual(
      expect.objectContaining({
        taskId: 'task-a',
        kind: 'referenced',
        viewScope: 'channel',
      }),
    );
  });

  it('create 和 reference 同时出现时 created 优先', () => {
    const artifacts = collectTaskCardArtifacts(
      [
        createBashToolCall('msg-1', 'verdent-manager message send --task-id task-a --message "1"'),
        createBashToolCall(
          'msg-2',
          'verdent-manager task create --name "Task A"',
          '{"success":true,"taskId":"task-a"}',
        ),
      ],
      {
        resolveTaskSnapshot: () => null,
        viewScope: 'main',
      },
    );

    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]).toEqual(
      expect.objectContaining({
        taskId: 'task-a',
        kind: 'created',
      }),
    );
  });

  it('忽略没有明确 taskId 的引用命令', () => {
    const artifacts = collectTaskCardArtifacts(
      [
        createBashToolCall('msg-1', 'verdent-manager message send --message "missing task id"'),
        createBashToolCall('msg-2', 'verdent-manager ui update-personalization --role-name Bob'),
      ],
      {
        resolveTaskSnapshot: () => null,
        viewScope: 'main',
      },
    );

    expect(artifacts).toEqual([]);
  });
});
