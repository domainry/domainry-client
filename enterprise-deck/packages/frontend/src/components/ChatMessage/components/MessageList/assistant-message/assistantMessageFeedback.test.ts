import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModelTransport } from '../../../../../models/modelTransport';
import {
  mapRatingToRatingType,
  mergeAssistantMessageFeedbackMetadata,
  persistAssistantMessageFeedback,
  reportAssistantMessageRatingEvent,
} from './assistantMessageFeedback';

const findMetadata = vi.fn();
const ratingEvent = vi.fn();
const updateMetadata = vi.fn();
const transport = {
  messages: {
    findMetadata,
    updateMetadata,
  },
  user: { ratingEvent },
} as unknown as ModelTransport;

describe('assistantMessageFeedback', () => {
  beforeEach(() => {
    findMetadata.mockReset();
    ratingEvent.mockReset();
    updateMetadata.mockReset();
  });

  it.each([
    [1, 2],
    [2, 2],
    [3, 2],
    [4, 1],
    [5, 1],
  ] as const)('maps a %i-star rating to rating type %i', (score, ratingType) => {
    expect(mapRatingToRatingType(score)).toBe(ratingType);
  });

  it('ignores rating event request failures', async () => {
    ratingEvent.mockRejectedValue(new Error('offline'));

    expect(() =>
      reportAssistantMessageRatingEvent({
        source: 'project',
        ratingType: 1,
        score: 5,
        sessionId: 'session-1',
        transport,
      }),
    ).not.toThrow();
    await Promise.resolve();

    expect(ratingEvent).toHaveBeenCalledWith({
      source: 'project',
      ratingType: 1,
      score: 5,
      sessionId: 'session-1',
    });
  });

  it('merges feedback without removing unrelated message metadata', () => {
    const result = mergeAssistantMessageFeedbackMetadata(
      {
        topicSessionId: 'topic-1',
        assistantFeedback: {
          reaction: 'like',
          updatedAt: 10,
        },
      },
      {
        rating: {
          score: 4,
          issueType: 'incomplete_or_too_shallow',
          comment: 'Needs more detail',
          submittedAt: 20,
        },
      },
      30,
    );

    expect(result).toEqual({
      topicSessionId: 'topic-1',
      assistantFeedback: {
        reaction: 'like',
        rating: {
          score: 4,
          issueType: 'incomplete_or_too_shallow',
          comment: 'Needs more detail',
          submittedAt: 20,
        },
        updatedAt: 30,
      },
    });
  });

  it('reads the latest metadata before persisting and updates the live turn', async () => {
    const latestMetadata = { checkpoint: { fileChangesCount: 2 } };
    findMetadata.mockResolvedValue(latestMetadata);
    updateMetadata.mockImplementation(async (_messageId, metadata) => ({ metadata }));
    const updateTurnMetadataByStatusMessageId = vi.fn();

    const result = await persistAssistantMessageFeedback({
      messageId: 42,
      session: { updateTurnMetadataByStatusMessageId },
      transport,
      patch: {
        rating: { score: 2, comment: 'Needs work', submittedAt: 20 },
      },
    });

    expect(findMetadata).toHaveBeenCalledWith(42);
    expect(updateMetadata).toHaveBeenCalledWith(42, result);
    expect(result.checkpoint).toEqual({ fileChangesCount: 2 });
    expect(result.assistantFeedback?.rating?.score).toBe(2);
    expect(updateTurnMetadataByStatusMessageId).toHaveBeenCalledWith(42, result);
  });

  it('rejects a durable id that has no database message row', async () => {
    await expect(
      persistAssistantMessageFeedback({
        messageId: 'durable-turn-id',
        session: { updateTurnMetadataByStatusMessageId: vi.fn() },
        transport,
        patch: { reaction: 'like' },
      }),
    ).rejects.toThrow('database-backed status message');
    expect(findMetadata).not.toHaveBeenCalled();
  });
});
