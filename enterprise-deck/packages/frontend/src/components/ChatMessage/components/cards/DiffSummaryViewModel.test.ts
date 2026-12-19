import type { ConversationMessageMetadata, StatusMessageCode } from '@verdent/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';

const mocks = vi.hoisted(() => ({
  logReviewChangesError: vi.fn(),
  telemetryLog: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: {
    confirmLoginWithModal: () => true,
  },
}));

vi.mock('@/components/Toast', () => ({
  toastController: {
    error: mocks.toastError,
  },
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    reviewerConfig: {
      multiModel: true,
    },
  },
}));

vi.mock('@/models/SessionModel', () => ({
  SessionModel: class {},
}));

vi.mock('@/services/LogEntry', () => ({
  LogEntry: {
    chatDuration: 'chat_duration',
  },
}));

vi.mock('@/services/TelemetryService', () => ({
  telemetryService: {
    log: mocks.telemetryLog,
  },
}));

vi.mock('@/utils/telemetryUtils', () => ({
  getSimpleTelemetryExt: () => ({}),
}));

vi.mock('./logReviewChanges', () => ({
  logReviewChangesError: mocks.logReviewChangesError,
}));

import { DiffSummaryViewModel } from './DiffSummaryViewModel';

type ReviewEventListeners = {
  'stepChangesCodeReview:turnUpdate'?: (
    sessionId: string,
    turnData: never,
    seq: number,
  ) => void;
  'stepChangesCodeReview:end'?: (
    sessionId: string,
    code: StatusMessageCode,
    detail?: string,
  ) => void;
};

function createHarness(metadata?: ConversationMessageMetadata) {
  const listeners: ReviewEventListeners = {};
  const start = vi.fn(async () => undefined);
  const stop = vi.fn();
  const session = {
    id: 'session-1',
    getCodeReviewChatboxData: () => ({
      thinkLevel: 1,
      agentModel: 'agent-model',
      planModel: 'plan-model',
      reviewModel: 'review-model',
    }),
  } as unknown as SessionModel;
  const project = {
    activeWorkspace: null,
    findWorkspaceBySessionId: () => null,
    eventSource: {
      on: (
        eventName: keyof ReviewEventListeners,
        listener: NonNullable<ReviewEventListeners[typeof eventName]>,
      ) => {
        listeners[eventName] = listener;
        return () => {
          delete listeners[eventName];
        };
      },
    },
    transport: {
      stepChangesCodeReview: {
        start,
        stop,
        getHistory: vi.fn(),
      },
    },
  } as unknown as ProjectModel;
  const viewModel = new DiffSummaryViewModel(session, project, 102, 101, metadata);

  return {
    listeners,
    start,
    stop,
    viewModel,
  };
}

describe('DiffSummaryViewModel', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('surfaces a Reviewer runtime failure instead of treating it as success', async () => {
    const { listeners, start, viewModel } = createHarness();

    await viewModel.generateCodeReview();
    const subSessionId = start.mock.calls[0]?.[0].subSessionId;
    listeners['stepChangesCodeReview:end']?.(
      subSessionId,
      'LLM_CALLS_LIMIT_EXCEEDED',
      'Account is running out of credits.',
    );

    expect(mocks.toastError).toHaveBeenCalledWith({
      title: 'Failed to generate code review',
      error: expect.objectContaining({
        message: 'Account is running out of credits.',
      }),
    });
    expect(mocks.logReviewChangesError).toHaveBeenCalled();
    expect(viewModel.isGenerating).toBe(false);
    expect(viewModel.isActive).toBe(false);
    expect(viewModel.reviewProcessStatus).toBe('error');
    expect(viewModel.reviewErrorDetail).toBe('Account is running out of credits.');
    expect(mocks.telemetryLog).not.toHaveBeenCalled();
  });

  it('restores a persisted Reviewer failure reason without an elapsed-time state', () => {
    const { viewModel } = createHarness({
      stepChangesCodeReview: {
        subSessionId: 'review-session',
        path: '',
        startedAt: 1_000,
        generatedAt: 49_000,
        statusCode: 'LLM_RATE_LIMIT_EXCEEDED',
        errorDetail: 'The selected review model is overloaded.',
      },
    });

    expect(viewModel.reviewProcessStatus).toBe('error');
    expect(viewModel.reviewErrorDetail).toBe(
      'The selected review model is overloaded.',
    );
    expect(viewModel.reviewStartTimestamp).toBe(1_000);
    expect(viewModel.reviewEndTimestamp).toBe(49_000);
  });

  it('ends the visible review state when starting the Reviewer fails', async () => {
    const { start, viewModel } = createHarness();
    start.mockRejectedValueOnce(new Error('Reviewer service unavailable'));

    await viewModel.generateCodeReview();

    expect(viewModel.isGenerating).toBe(false);
    expect(viewModel.isActive).toBe(false);
    expect(viewModel.reviewProcessStatus).toBe('error');
    expect(viewModel.reviewErrorDetail).toBe('Reviewer service unavailable');
    expect(viewModel.reviewEndTimestamp).toEqual(expect.any(Number));
  });

  it('fails an empty Reviewer run when no visible progress arrives within two minutes', async () => {
    vi.useFakeTimers();
    const { stop, viewModel } = createHarness();

    await viewModel.generateCodeReview();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(stop).toHaveBeenCalledTimes(1);
    expect(viewModel.isGenerating).toBe(false);
    expect(viewModel.reviewProcessStatus).toBe('error');
    expect(viewModel.reviewErrorDetail).toContain('within 2 minutes');
  });

  it('treats an interrupt as stopped without showing an error', async () => {
    const { listeners, start, viewModel } = createHarness();

    await viewModel.generateCodeReview();
    const reviewStartTimestamp = viewModel.reviewStartTimestamp;
    const subSessionId = start.mock.calls[0]?.[0].subSessionId;
    expect(reviewStartTimestamp).toEqual(expect.any(Number));
    expect(viewModel.reviewEndTimestamp).toBeNull();
    listeners['stepChangesCodeReview:end']?.(subSessionId, 'interrupt');

    expect(mocks.toastError).not.toHaveBeenCalled();
    expect(mocks.logReviewChangesError).not.toHaveBeenCalled();
    expect(mocks.telemetryLog).toHaveBeenCalledWith(
      'chat_duration',
      expect.objectContaining({
        target: 'codereview_stop',
      }),
    );
    expect(viewModel.isGenerating).toBe(false);
    expect(viewModel.isActive).toBe(false);
    expect(viewModel.reviewProcessStatus).toBe('stopped');
    expect(viewModel.reviewEndTimestamp).toEqual(expect.any(Number));
    expect(viewModel.reviewEndTimestamp ?? 0).toBeGreaterThanOrEqual(
      reviewStartTimestamp ?? 0,
    );
  });

  it('fails a successful end without any review output instead of showing an empty card', async () => {
    const { listeners, start, viewModel } = createHarness();

    await viewModel.generateCodeReview();
    const subSessionId = start.mock.calls[0]?.[0].subSessionId;
    listeners['stepChangesCodeReview:end']?.(subSessionId, 'success');

    expect(viewModel.reviewProcessStatus).toBe('error');
    expect(viewModel.reviewErrorDetail).toContain('without producing a review report');
    expect(mocks.toastError).toHaveBeenCalledWith({
      title: 'Failed to generate code review',
      error: expect.objectContaining({
        message: expect.stringContaining('without producing a review report'),
      }),
    });
    expect(mocks.logReviewChangesError).toHaveBeenCalled();
    expect(viewModel.isGenerating).toBe(false);
    expect(viewModel.isActive).toBe(false);
  });

  it('keeps a successful end as success when the Reviewer produced output', async () => {
    const { listeners, start, viewModel } = createHarness();

    await viewModel.generateCodeReview();
    const subSessionId = start.mock.calls[0]?.[0].subSessionId;
    listeners['stepChangesCodeReview:turnUpdate']?.(
      subSessionId,
      {
        agentWorkingTree: {
          messages: [
            {
              type: 'toolCall',
              toolName: 'spawn_subagent',
              toolInput: { subagent_type: 'Reviewer' },
              childTree: { messages: [] },
            },
          ],
        },
      } as never,
      1,
    );
    listeners['stepChangesCodeReview:end']?.(subSessionId, 'success');

    expect(viewModel.reviewProcessStatus).toBe('success');
    expect(viewModel.reviewErrorDetail).toBeNull();
    expect(mocks.toastError).not.toHaveBeenCalled();
    expect(viewModel.isGenerating).toBe(false);
  });
});

describe('local review', () => {
  it('uses the original turn and restores a local report without remote history', async () => {
    const report = '**Explanation**: OK';
    const start = vi.fn(async () => report);
    vi.stubGlobal('praxisReview', { available: () => true, start });
    try {
      const { viewModel, start: remote } = createHarness();
      await viewModel.generateCodeReview();
      expect(start).toHaveBeenCalledWith('session-1', 101, 102, expect.any(AbortSignal));
      expect(remote).not.toHaveBeenCalled();
      expect(viewModel.reviewerReport).toBe(report);
      const restored = createHarness({
        stepChangesCodeReview: {
          localReport: report, subSessionId: 'local', path: '', startedAt: 1, generatedAt: 2, statusCode: 'success',
        },
      });
      expect(restored.viewModel.reviewerReport).toBe(report);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
