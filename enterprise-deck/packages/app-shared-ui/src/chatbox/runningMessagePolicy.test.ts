import { describe, expect, it, vi } from 'vitest';
import {
  sendRunningAwareUserMessage,
  shouldFallbackDirectSendFailureToQueue,
  shouldFallbackSteerFailureToQueue,
  shouldSteerRunningMessage,
} from './runningMessagePolicy';

describe('shouldSteerRunningMessage', () => {
  const baseInput = {
    sessionStatus: 'running',
    lastTurnWip: false,
    expectedTurnId: 42,
    hasPermissionPending: false,
    projectType: 'local',
    source: 'steer' as const,
    editingQueueMessageId: null,
    message: { mode: 'normal' as const },
  };

  it('steers normal prompts for running local and cloud sessions', () => {
    expect(shouldSteerRunningMessage(baseInput)).toBe(true);
    expect(shouldSteerRunningMessage({ ...baseInput, projectType: 'cloud' })).toBe(true);
  });

  it('keeps unsupported and non-steer inputs on the queue path', () => {
    expect(shouldSteerRunningMessage({ ...baseInput, source: 'keyboard' })).toBe(false);
    expect(shouldSteerRunningMessage({ ...baseInput, source: 'button' })).toBe(false);
    expect(shouldSteerRunningMessage({ ...baseInput, projectType: 'remote' })).toBe(false);
    expect(shouldSteerRunningMessage({ ...baseInput, source: 'queue' })).toBe(false);
    expect(shouldSteerRunningMessage({ ...baseInput, editingQueueMessageId: 'queued_1' })).toBe(
      false,
    );
    expect(shouldSteerRunningMessage({ ...baseInput, expectedTurnId: null })).toBe(false);
    expect(shouldSteerRunningMessage({ ...baseInput, hasPermissionPending: true })).toBe(false);
  });

  it('requires a running or wip session', () => {
    expect(
      shouldSteerRunningMessage({ ...baseInput, sessionStatus: 'idle', lastTurnWip: false }),
    ).toBe(false);
    expect(
      shouldSteerRunningMessage({ ...baseInput, sessionStatus: 'idle', lastTurnWip: true }),
    ).toBe(true);
  });

  it('does not steer manager, longrun, plan, or reply-like messages', () => {
    expect(shouldSteerRunningMessage({ ...baseInput, message: { mode: 'manager' } })).toBe(false);
    expect(shouldSteerRunningMessage({ ...baseInput, message: { mode: 'longrun' } })).toBe(false);
    expect(shouldSteerRunningMessage({ ...baseInput, message: { mode: 'plan' } })).toBe(false);
    expect(
      shouldSteerRunningMessage({
        ...baseInput,
        message: { mode: 'normal', initiatedByManager: true },
      }),
    ).toBe(false);
    expect(
      shouldSteerRunningMessage({
        ...baseInput,
        message: { mode: 'normal', reply_to: { message_id: 'm1', author: 'A', text: 'hi' } },
      }),
    ).toBe(false);
    expect(
      shouldSteerRunningMessage({
        ...baseInput,
        message: { mode: 'normal', planRules: [{ type: 'builtin', prompt: 'rule' }] },
      }),
    ).toBe(false);
  });

  it('falls back only for authoritative steer race errors', () => {
    expect(shouldFallbackSteerFailureToQueue(new Error('agentBusy'))).toBe(true);
    expect(shouldFallbackSteerFailureToQueue({ errorCode: 'runningSteerTargetInactive' })).toBe(
      true,
    );
    expect(shouldFallbackSteerFailureToQueue(new Error('unauthorized'))).toBe(false);
    expect(shouldFallbackSteerFailureToQueue({ errorCode: 'networkError' })).toBe(false);
  });

  it('uses only authoritative agentBusy as the direct-send queue fallback', () => {
    expect(shouldFallbackDirectSendFailureToQueue(new Error('agentBusy'))).toBe(true);
    expect(shouldFallbackDirectSendFailureToQueue({ errorCode: 'agentBusy' })).toBe(true);
    expect(
      shouldFallbackDirectSendFailureToQueue({ errorCode: 'runningSteerTargetInactive' }),
    ).toBe(false);
    expect(shouldFallbackDirectSendFailureToQueue(new Error('networkError'))).toBe(false);
  });
});

describe('sendRunningAwareUserMessage', () => {
  const baseInput = {
    sessionStatus: 'running',
    lastTurnWip: false,
    expectedTurnId: 42,
    hasPermissionPending: false,
    projectType: 'cloud',
    source: 'keyboard' as const,
    editingQueueMessageId: null,
    message: { mode: 'normal' as const },
  };

  it('keeps ordinary running prompts on the queue path by default', async () => {
    const sendMessage = vi.fn(async () => true);
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({ ...baseInput, sendMessage, addToQueue });

    expect(result).toEqual({ kind: 'queued' });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(addToQueue).toHaveBeenCalledTimes(1);
  });

  it('sends explicit cloud steer with the active turn id', async () => {
    const sendMessage = vi.fn(async () => true);
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({
      ...baseInput,
      source: 'steer',
      sendMessage,
      addToQueue,
    });

    expect(result).toEqual({ kind: 'sent' });
    expect(sendMessage).toHaveBeenCalledWith({ expectedTurnId: 42 });
    expect(addToQueue).not.toHaveBeenCalled();
  });

  it('falls back to queue for authoritative steer races', async () => {
    const sendMessage = vi.fn(async () => {
      throw new Error('agentBusy');
    });
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({
      ...baseInput,
      source: 'steer',
      sendMessage,
      addToQueue,
    });

    expect(result).toEqual({ kind: 'queued' });
    expect(addToQueue).toHaveBeenCalledTimes(1);
  });

  it('does not turn unknown delivery failures into duplicate queued work', async () => {
    const sendMessage = vi.fn(async () => {
      throw new Error('networkError');
    });
    const addToQueue = vi.fn(async () => true);

    await expect(
      sendRunningAwareUserMessage({
        ...baseInput,
        source: 'steer',
        sendMessage,
        addToQueue,
      }),
    ).rejects.toThrow('networkError');
    expect(addToQueue).not.toHaveBeenCalled();
  });

  it('uses direct send outside running and explicit queue states', async () => {
    const sendMessage = vi.fn(async () => true);
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({
      ...baseInput,
      sessionStatus: 'idle',
      lastTurnWip: false,
      sendMessage,
      addToQueue,
    });

    expect(result).toEqual({ kind: 'sent' });
    expect(sendMessage).toHaveBeenCalledWith({});
    expect(addToQueue).not.toHaveBeenCalled();
  });

  it('queues a stale-idle direct send when the server authoritatively returns agentBusy', async () => {
    const sendMessage = vi.fn(async () => {
      throw new Error('agentBusy');
    });
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({
      ...baseInput,
      sessionStatus: 'idle',
      lastTurnWip: false,
      sendMessage,
      addToQueue,
    });

    expect(result).toEqual({ kind: 'queued' });
    expect(sendMessage).toHaveBeenCalledWith({});
    expect(addToQueue).toHaveBeenCalledTimes(1);
  });

  it('does not queue an ambiguous stale-idle direct-send failure', async () => {
    const sendMessage = vi.fn(async () => {
      throw new Error('networkError');
    });
    const addToQueue = vi.fn(async () => true);

    await expect(
      sendRunningAwareUserMessage({
        ...baseInput,
        sessionStatus: 'idle',
        lastTurnWip: false,
        sendMessage,
        addToQueue,
      }),
    ).rejects.toThrow('networkError');
    expect(addToQueue).not.toHaveBeenCalled();
  });

  it('keeps explicit queue sends on the queue path', async () => {
    const sendMessage = vi.fn(async () => true);
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({
      ...baseInput,
      sessionStatus: 'idle',
      lastTurnWip: false,
      source: 'queue',
      sendMessage,
      addToQueue,
    });

    expect(result).toEqual({ kind: 'queued' });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(addToQueue).toHaveBeenCalledTimes(1);
  });

  it('keeps ordinary sends behind an existing active queue during an idle gap', async () => {
    const sendMessage = vi.fn(async () => true);
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({
      ...baseInput,
      sessionStatus: 'idle',
      lastTurnWip: false,
      source: 'button',
      hasQueuedMessages: true,
      sendMessage,
      addToQueue,
    });

    expect(result).toEqual({ kind: 'queued' });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(addToQueue).toHaveBeenCalledTimes(1);
  });

  it('starts a fresh turn without resuming a queue paused by user interruption', async () => {
    const sendMessage = vi.fn(async () => true);
    const addToQueue = vi.fn(async () => true);

    const result = await sendRunningAwareUserMessage({
      ...baseInput,
      source: 'queue',
      hasQueuedMessages: true,
      queuePausedByInterruption: true,
      sendMessage,
      addToQueue,
    });

    expect(result).toEqual({ kind: 'sent' });
    expect(sendMessage).toHaveBeenCalledWith({});
    expect(addToQueue).not.toHaveBeenCalled();
  });

  it('does not hide Busy by adding a fresh-turn send to the paused queue', async () => {
    const sendMessage = vi.fn(async () => {
      throw new Error('agentBusy');
    });
    const addToQueue = vi.fn(async () => true);

    await expect(
      sendRunningAwareUserMessage({
        ...baseInput,
        source: 'queue',
        hasQueuedMessages: true,
        queuePausedByInterruption: true,
        sendMessage,
        addToQueue,
      }),
    ).rejects.toThrow('agentBusy');

    expect(addToQueue).not.toHaveBeenCalled();
  });
});
