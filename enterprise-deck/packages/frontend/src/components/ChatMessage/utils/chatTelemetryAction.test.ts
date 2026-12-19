import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/Chatbox/logChatbox', () => ({
  getChatTelemetryContext: vi.fn((session?: { telemetry?: { from: string; page: string } }) => {
    return session?.telemetry ?? { from: 'manager', page: 'manager' };
  }),
}));

vi.mock('@/utils/telemetryUtils', () => ({
  buildBaseTelemetryExt: vi.fn(async () => ({
    session_id: 'session-1',
    input: 'base input',
    workspace: '/repo',
  })),
}));

import { buildChatTelemetryAction } from './chatTelemetryAction';

describe('buildChatTelemetryAction', () => {
  it('uses chat telemetry context for from/page', async () => {
    const action = await buildChatTelemetryAction(
      { session: { telemetry: { from: 'manager', page: 'task' } } as never },
      'click',
      'target_a',
    );

    expect(action).toMatchObject({
      from: 'manager',
      page: 'task',
      type: 'click',
      target: 'target_a',
    });
  });

  it('merges ext params after base ext', async () => {
    const action = await buildChatTelemetryAction({ session: null }, 'display', 'target_b', {
      input: 'override input',
      question_num: 2,
    });

    expect(action.ext).toEqual({
      session_id: 'session-1',
      workspace: '/repo',
      input: 'override input',
      question_num: 2,
    });
  });
});
