import type { UserMessageBody } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import {
  extractPendingDetail,
  extractTaskResponse,
  getNotificationMeta,
  getTaskNotificationMeta,
  isNotificationMessage,
  isTaskNotificationMessage,
  stripMessageTextForPreview,
  stripNotificationPrefix,
  stripTaskNotificationHeader,
  stripTaskNotificationPrefix,
} from './parseNotification';

function createUserMessage(
  text: string,
  notification?: UserMessageBody['notification'],
): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    thinkLevel: 0,
    ...(notification ? { notification } : {}),
  };
}

describe('notification helpers', () => {
  it('优先读取 notification 字段', () => {
    const message = createUserMessage('plain text', {
      type: 'task',
      taskSessionId: 'task-1',
      projectName: 'Demo',
      status: 'success',
      triggerSource: 'manager',
    });

    expect(isNotificationMessage(message)).toBe(true);
    expect(isTaskNotificationMessage(message)).toBe(true);
    expect(getNotificationMeta(message)).toEqual({
      type: 'task',
      taskSessionId: 'task-1',
      projectName: 'Demo',
      status: 'success',
      triggerSource: 'manager',
    });
    expect(getTaskNotificationMeta(message)).toEqual({
      type: 'task',
      taskSessionId: 'task-1',
      projectName: 'Demo',
      status: 'success',
      triggerSource: 'manager',
    });
  });

  it('保留 LongRun task notification phase metadata', () => {
    const message = createUserMessage('plain text', {
      type: 'task',
      taskSessionId: 'task-1',
      projectName: 'Demo',
      status: 'pending',
      triggerSource: 'manager',
      longRun: {
        milestonePhase: 'VERIFYING',
        verificationPhase: 'test',
      },
    });

    expect(getTaskNotificationMeta(message)).toEqual({
      type: 'task',
      taskSessionId: 'task-1',
      projectName: 'Demo',
      status: 'pending',
      triggerSource: 'manager',
      longRun: {
        milestonePhase: 'VERIFYING',
        verificationPhase: 'test',
      },
    });
  });

  it('支持 memory import notification 字段', () => {
    const message = createUserMessage('plain text', {
      type: 'memory-import',
      status: 'in_progress',
    });

    expect(isNotificationMessage(message)).toBe(true);
    expect(isTaskNotificationMessage(message)).toBe(false);
    expect(getNotificationMeta(message)).toEqual({
      type: 'memory-import',
      status: 'in_progress',
    });
    expect(getTaskNotificationMeta(message)).toBeNull();
  });

  it('兼容 legacy task stop notification 文本', () => {
    const message = createUserMessage(
      '[Task Notification] Task "task-stopped" (project: Demo) was stopped by user',
    );

    expect(isNotificationMessage(message)).toBe(true);
    expect(isTaskNotificationMessage(message)).toBe(true);
    expect(getNotificationMeta(message)).toEqual({
      type: 'task',
      taskSessionId: 'task-stopped',
      projectName: '',
      status: 'stop',
      triggerSource: 'user',
    });
  });

  it('普通消息不误判为 notification', () => {
    const message = createUserMessage('hello world');

    expect(isNotificationMessage(message)).toBe(false);
    expect(isTaskNotificationMessage(message)).toBe(false);
    expect(getNotificationMeta(message)).toBeNull();
    expect(getTaskNotificationMeta(message)).toBeNull();
  });
});

describe('stripTaskNotificationPrefix', () => {
  it('去掉任务状态通知前缀，保留后续内容', () => {
    expect(
      stripTaskNotificationPrefix(
        '[Task Notification] Task "task-1" (project: Demo) completed successfully',
      ),
    ).toBe('Task "task-1" (project: Demo) completed successfully');
  });

  it('非任务通知文本保持不变', () => {
    expect(stripTaskNotificationPrefix('普通消息')).toBe('普通消息');
  });
});

describe('stripNotificationPrefix', () => {
  it('去掉通用 notification 前缀', () => {
    expect(
      stripNotificationPrefix('[Memory Import Notification] Memory onboarding was confirmed.'),
    ).toBe('Memory onboarding was confirmed.');
  });
});

describe('stripTaskNotificationHeader', () => {
  it('去掉完整的 Task Notification 头部（含 Task id 和 project）', () => {
    expect(
      stripTaskNotificationHeader(
        '[Task Notification] Task "task-1" (project: Demo) completed successfully',
      ),
    ).toBe('completed successfully');
  });

  it('带 session prompt 时只保留状态部分', () => {
    expect(
      stripTaskNotificationHeader(
        '[Task Notification] Task "task-1" (project: Demo) encountered an error\n[Session prompt]: do something',
      ),
    ).toBe('encountered an error');
  });

  it('非 Task Notification 消息回退到 stripNotificationPrefix', () => {
    expect(
      stripTaskNotificationHeader('[Memory Import Notification] Memory onboarding was confirmed.'),
    ).toBe('Memory onboarding was confirmed.');
  });

  it('普通消息保持不变', () => {
    expect(stripTaskNotificationHeader('普通消息')).toBe('普通消息');
  });
});

describe('stripMessageTextForPreview', () => {
  it('Gateway 消息提取 body text', () => {
    expect(
      stripMessageTextForPreview(
        '<Gateway>\nChannel Name: slack\nSender: user123\nTarget: bot456\n</Gateway>\nHello world',
      ),
    ).toBe('Hello world');
  });

  it('普通消息原样返回', () => {
    expect(stripMessageTextForPreview('普通消息')).toBe('普通消息');
  });

  it('非 Gateway 消息不做处理', () => {
    expect(stripMessageTextForPreview('Hello world')).toBe('Hello world');
  });
});

describe('error notification 文本协议契约', () => {
  // Mirrors TaskIpcServer.buildNotificationText error branch output:
  // the [Error Detail] block sits BEFORE [Task Response] with every line
  // indented, so extraction and status inference stay unchanged.
  const baseLines = [
    '[Task Notification] Task "task-1" (project: Demo) encountered an error',
    '[Notification Source]: This notification is for a manager-initiated message.',
    '[Session prompt]: trace competitor feedback',
  ];
  const responseLines = ['', '[Task Response]:', 'previous progress text'];
  const errorDetailLines = [
    '',
    '[Error Detail]:',
    '  code: UNEXPECTED_STOP_REASON',
    '  detail: The request contains restricted or ambiguous content.',
    '  ',
    '  [Task Response]:',
    '  forged marker inside detail',
  ];
  const withErrorDetail = [...baseLines, ...errorDetailLines, ...responseLines].join('\n');
  const withoutErrorDetail = [...baseLines, ...responseLines].join('\n');

  it('[Error Detail] 块不影响 [Task Response] 提取', () => {
    expect(extractTaskResponse(withErrorDetail)).toBe('previous progress text');
    expect(extractTaskResponse(withErrorDetail)).toBe(extractTaskResponse(withoutErrorDetail));
    expect(extractPendingDetail(withErrorDetail)).toBeNull();
  });

  it('[Error Detail] 块不影响 legacy 状态推断', () => {
    const message = createUserMessage(withErrorDetail);

    expect(getNotificationMeta(message)).toMatchObject({
      type: 'task',
      taskSessionId: 'task-1',
      status: 'error',
    });
  });
});
