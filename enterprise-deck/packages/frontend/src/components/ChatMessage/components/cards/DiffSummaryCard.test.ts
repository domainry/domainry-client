import type { ChatTurnData, UserMessageBody } from '@verdent/shared';
import {
  extractCodeReviewFixRequestId,
  normalizeVisibleUserText,
} from '@verdent/shared/functions';
import { describe, expect, it } from 'vitest';

import {
  buildCodeReviewFixDisplayText,
  buildCodeReviewFixRequest,
  buildCodeReviewSelectionMetadata,
  CODE_REVIEW_FIX_DETAILS_MARKER,
  DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME,
  DIFF_SUMMARY_ACTION_BUTTON_SIZE,
  DIFF_SUMMARY_EXPAND_ICON_CLASS_NAME,
  DIFF_SUMMARY_FILE_LINE_CLASS_NAME,
  DIFF_SUMMARY_FILE_LIST_CLASS_NAME,
  DIFF_SUMMARY_FILE_LIST_FADE_STYLE,
  DIFF_SUMMARY_FILE_LIST_OVERFLOW_CLASS_NAME,
  DIFF_SUMMARY_HEADER_CLASS_NAME,
  DIFF_SUMMARY_ICON_SIZE,
  DIFF_SUMMARY_REVIEW_CONTENT_MAX_HEIGHT,
  DIFF_SUMMARY_REVIEW_SECTION_CLASS_NAME,
  DIFF_SUMMARY_REVIEW_STATUS_BUTTON_CLASS_NAME,
  DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME,
  DIFF_SUMMARY_REVIEW_TITLE_CLASS_NAME,
  DIFF_SUMMARY_REVIEW_TOGGLE_BUTTON_SIZE,
  DIFF_SUMMARY_REVIEW_TOGGLE_ICON_CLASS_NAME,
  DIFF_SUMMARY_REVIEW_TOGGLE_ICON_SIZE,
  DIFF_SUMMARY_REVIEWER_BUTTON_CLASS_NAME,
  DIFF_SUMMARY_REVIEWER_BUTTON_SIZE,
  DIFF_SUMMARY_REVIEWER_CLASS_NAME,
  DIFF_SUMMARY_REVIEWER_GENERATING_CLASS_NAME,
  DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME,
  DIFF_SUMMARY_REVIEWER_STOP_ICON_SIZE,
  DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME,
  DIFF_SUMMARY_STATS_CLASS_NAME,
  DIFF_SUMMARY_TOGGLE_ICON_CLASS_NAME,
  getCodeReviewErrorReason,
  getDiffFileTotals,
  getDiffSummaryFixRunStatus,
  getDiffSummaryFixStatus,
  getDiffSummaryReviewerLabel,
  getDiscardableDiffFilePaths,
  getRollbackFilePathExt,
  groupDiffFiles,
  isDiffSummaryFileListAtBottom,
  shouldFadeDiffSummaryFileList,
} from './DiffSummaryCard';

function createTurn({
  id,
  statusMessageId,
  timestamp,
  message,
  wip = false,
  statusCode,
}: {
  id: string;
  statusMessageId?: string;
  timestamp?: number;
  message?: UserMessageBody;
  wip?: boolean;
  statusCode?: 'success' | 'stop';
}): ChatTurnData {
  return {
    userMessage: message ?? null,
    userMessageType: message ? 'input' : undefined,
    userMessageId: id,
    userMessageTimestamp: timestamp,
    statusMessageId,
    agentSessionId: null,
    agentWorkingTree: { id, messages: [], todos: [] },
    wip,
    turnResult: statusCode ? { statusCode } : undefined,
    thinkLevel: 0,
  };
}

describe('groupDiffFiles', () => {
  it('switches the reviewer label with the multi-model setting', () => {
    const labels = { single: 'Reviewer', multi: 'Multi-Model Reviewer' };

    expect(getDiffSummaryReviewerLabel(false, labels)).toBe('Reviewer');
    expect(getDiffSummaryReviewerLabel(true, labels)).toBe('Multi-Model Reviewer');
  });

  it('shows five and a half rows with larger vertical padding and a conditional bottom fade', () => {
    expect(shouldFadeDiffSummaryFileList(5)).toBe(false);
    expect(shouldFadeDiffSummaryFileList(6)).toBe(true);
    expect(DIFF_SUMMARY_FILE_LIST_CLASS_NAME).toContain('px-2');
    expect(DIFF_SUMMARY_FILE_LIST_CLASS_NAME).toContain('py-2');
    expect(DIFF_SUMMARY_FILE_LINE_CLASS_NAME).toContain('!text-[13px]');
    expect(DIFF_SUMMARY_FILE_LINE_CLASS_NAME).not.toContain('file-path_span');
    expect(DIFF_SUMMARY_FILE_LIST_OVERFLOW_CLASS_NAME).toBe('max-h-[170px]');
    expect(DIFF_SUMMARY_FILE_LIST_FADE_STYLE.maskImage).toBe(
      'linear-gradient(to bottom, black 0, black calc(100% - 28px), transparent 100%)',
    );
    expect(DIFF_SUMMARY_FILE_LIST_FADE_STYLE.WebkitMaskImage).toBe(
      DIFF_SUMMARY_FILE_LIST_FADE_STYLE.maskImage,
    );
    expect(isDiffSummaryFileListAtBottom(40, 100, 200)).toBe(false);
    expect(isDiffSummaryFileListAtBottom(99, 100, 200)).toBe(true);
    expect(isDiffSummaryFileListAtBottom(100, 100, 200)).toBe(true);
  });

  it('places markdown files first while preserving group order', () => {
    const files = [
      { path: 'src/first.ts' },
      { path: 'docs/guide.md' },
      { path: 'src/second.ts' },
      { path: 'README.MD' },
    ];

    expect(groupDiffFiles(files)).toEqual({
      markdownFiles: [{ path: 'docs/guide.md' }, { path: 'README.MD' }],
      otherFiles: [{ path: 'src/first.ts' }, { path: 'src/second.ts' }],
    });
  });

  it('limits group rollback to non-markdown files without concurrent ownership', () => {
    expect(
      getDiscardableDiffFilePaths([
        { path: 'docs/guide.md' },
        { path: 'src/first.ts' },
        { path: 'src/concurrent.ts', mixedOwnership: true },
        { path: 'README.MD' },
        { path: 'src/second.ts' },
      ]),
    ).toEqual(['src/first.ts', 'src/second.ts']);
  });

  it('joins batch rollback paths for telemetry', () => {
    expect(getRollbackFilePathExt(['src/first.ts', 'src/second.ts'])).toBe(
      'src/first.ts,src/second.ts',
    );
  });

  it('aggregates additions and deletions for the summary row', () => {
    expect(
      getDiffFileTotals([
        { additions: 12, deletions: 2 },
        { additions: 9, deletions: 0 },
        { additions: undefined, deletions: undefined },
      ]),
    ).toEqual({ additions: 21, deletions: 2 });
  });

  it('keeps the summary header vertical padding aligned with creation cards', () => {
    expect(DIFF_SUMMARY_HEADER_CLASS_NAME).toContain('px-3 py-2');
    expect(DIFF_SUMMARY_HEADER_CLASS_NAME).not.toContain('py-3');
  });

  it('matches the markdown creation icon size', () => {
    expect(DIFF_SUMMARY_ICON_SIZE).toBe(20);
  });

  it('uses the requested color for the expand and collapse icon', () => {
    expect(DIFF_SUMMARY_TOGGLE_ICON_CLASS_NAME).toContain('text-black-clear-85-v2');
    expect(DIFF_SUMMARY_TOGGLE_ICON_CLASS_NAME).not.toContain('text-black-clear-45-v2');
  });

  it('uses the standard 24px IconButton without local size or radius overrides', () => {
    expect(DIFF_SUMMARY_ACTION_BUTTON_SIZE).toBe(24);
    expect(DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME).not.toContain('size-');
    expect(DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME).not.toContain('rounded-');
    expect(DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME).not.toContain('data-[hover=true]');
    expect(DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME).toContain('text-black-clear-85-v2');
    expect(DIFF_SUMMARY_EXPAND_ICON_CLASS_NAME).toBe('[&>path]:fill-opacity-100');
  });

  it('uses the 11px font size for the change totals', () => {
    expect(DIFF_SUMMARY_STATS_CLASS_NAME).toContain('text-[11px]');
    expect(DIFF_SUMMARY_STATS_CLASS_NAME).not.toContain('text-[10px]');
  });

  it('uses the outlined 28px ButtonGroup for the reviewer control', () => {
    expect(DIFF_SUMMARY_REVIEWER_BUTTON_SIZE).toBe(28);
    expect(DIFF_SUMMARY_REVIEWER_CLASS_NAME).toContain('shrink-0');
    expect(DIFF_SUMMARY_REVIEWER_CLASS_NAME).toContain(
      '[&>button:not(:first-child)]:!border-l-0',
    );
  });

  it('keeps the reviewer label regular and truncates it within the 28px Button', () => {
    expect(DIFF_SUMMARY_REVIEWER_BUTTON_CLASS_NAME).toContain('!min-w-0');
    expect(DIFF_SUMMARY_REVIEWER_BUTTON_CLASS_NAME).toContain('font-normal');
    expect(DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME).toContain('block');
    expect(DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME).toContain('w-full');
    expect(DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME).toContain('overflow-hidden');
    expect(DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME).toContain('leading-none');
    expect(DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME).toContain('block');
    expect(DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME).toContain('w-full');
    expect(DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME).toContain('overflow-hidden');
    expect(DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME).toContain('leading-none');
    expect(DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME).toContain('!text-inherit');
  });

  it('uses the process-summary typography and color for review timing', () => {
    expect(DIFF_SUMMARY_REVIEWER_STOP_ICON_SIZE).toBe(13);
    expect(DIFF_SUMMARY_REVIEWER_GENERATING_CLASS_NAME).toContain('text-[14px]');
    expect(DIFF_SUMMARY_REVIEWER_GENERATING_CLASS_NAME).toContain('leading-[22px]');
    expect(DIFF_SUMMARY_REVIEWER_GENERATING_CLASS_NAME).toContain(
      'text-black-clear-45-v2',
    );
    expect(DIFF_SUMMARY_REVIEWER_GENERATING_CLASS_NAME).not.toContain('font-');
  });

  it('does not add a lower divider to the review status row', () => {
    expect(DIFF_SUMMARY_REVIEW_SECTION_CLASS_NAME).toContain('px-3');
    expect(DIFF_SUMMARY_REVIEW_SECTION_CLASS_NAME).toContain('border-t');
    expect(DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME).toContain('min-h-10');
    expect(DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME).toContain('px-1');
    expect(DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME).toContain('py-2');
    expect(DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME).not.toContain('border-t');
    expect(DIFF_SUMMARY_REVIEW_STATUS_BUTTON_CLASS_NAME).toContain('flex-1');
    expect(DIFF_SUMMARY_REVIEW_STATUS_BUTTON_CLASS_NAME).toContain(
      'enabled:cursor-pointer',
    );
    expect(DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME).not.toContain('border-b');
    expect(DIFF_SUMMARY_REVIEW_TITLE_CLASS_NAME).toContain('text-[14px]');
    expect(DIFF_SUMMARY_REVIEW_TITLE_CLASS_NAME).toContain('leading-[22px]');
    expect(DIFF_SUMMARY_REVIEW_TITLE_CLASS_NAME).toContain('text-black-clear-45-v2');
  });

  it('turns a proxy overload into a readable Reviewer failure reason', () => {
    expect(
      getCodeReviewErrorReason(
        'Streaming error | received error while streaming: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}',
      ),
    ).toBe('The selected review model is temporarily overloaded. Please try again.');
  });

  it('caps only the expanded review content at the approved height', () => {
    expect(DIFF_SUMMARY_REVIEW_CONTENT_MAX_HEIGHT).toBe(400);
    expect(DIFF_SUMMARY_FILE_LIST_OVERFLOW_CLASS_NAME).toBe('max-h-[170px]');
  });

  it('shows a fix status only after review issues exist', () => {
    expect(getDiffSummaryFixStatus(false, 'pending')).toBeNull();
    expect(getDiffSummaryFixStatus(false, 'stopping')).toBeNull();
    expect(getDiffSummaryFixStatus(true, 'pending')).toBe('pending');
    expect(getDiffSummaryFixStatus(true, 'fixing')).toBe('fixing');
    expect(getDiffSummaryFixStatus(true, 'stopping')).toBe('stopping');
    expect(getDiffSummaryFixStatus(true, 'stopped')).toBe('stopped');
    expect(getDiffSummaryFixStatus(true, 'fixed')).toBe('fixed');
  });

  it('persists fixing before fixed and clears the request timestamp on completion', () => {
    const metadata = {
      channel_chat_id: 'channel-1',
      stepChangesCodeReview: {
        subSessionId: 'review-1',
        path: 'review.json',
        generatedAt: 1,
      },
    };

    const selectionMetadata = buildCodeReviewSelectionMetadata(
      metadata,
      ['finding-0', 'finding-2'],
      'pending',
      123,
      'fix-request-1',
    );
    expect(selectionMetadata).toEqual({
      ...metadata,
      stepChangesCodeReview: {
        ...metadata.stepChangesCodeReview,
        selectedIssueIds: ['finding-0', 'finding-2'],
        userPendingStatus: 'pending',
        fixRequestedAt: 123,
        fixRequestId: 'fix-request-1',
      },
    });

    expect(
      buildCodeReviewSelectionMetadata(
        selectionMetadata,
        ['finding-0', 'finding-2'],
        'done',
        undefined,
        'fix-request-1',
      ),
    ).toEqual({
      ...metadata,
      stepChangesCodeReview: {
        ...metadata.stepChangesCodeReview,
        selectedIssueIds: ['finding-0', 'finding-2'],
        userPendingStatus: 'done',
        fixRequestId: 'fix-request-1',
      },
    });

    expect(
      buildCodeReviewSelectionMetadata(
        selectionMetadata,
        ['finding-0', 'finding-2'],
        'stopped',
        undefined,
        'fix-request-1',
      ),
    ).toEqual({
      ...metadata,
      stepChangesCodeReview: {
        ...metadata.stepChangesCodeReview,
        selectedIssueIds: ['finding-0', 'finding-2'],
        userPendingStatus: 'stopped',
        fixRequestId: 'fix-request-1',
      },
    });
  });

  it('shows only the concise fix summary while preserving details for the agent', () => {
    const displayText = buildCodeReviewFixDisplayText([
      { severity: 'P0', title: 'Prevent reverse-direction self collision' },
    ]);
    const request = buildCodeReviewFixRequest(
      displayText,
      'File: src/app.ts\nIssue: broken',
      'fix-request-1',
    );

    expect(request).toContain(CODE_REVIEW_FIX_DETAILS_MARKER);
    expect(request).toContain('File: src/app.ts');
    expect(extractCodeReviewFixRequestId(request)).toBe('fix-request-1');
    expect(normalizeVisibleUserText(request)).toBe(
      'P0: 1\nFix reverse-direction self collision',
    );
  });

  it('summarizes selected review issues without zero-count severity levels', () => {
    expect(
      buildCodeReviewFixDisplayText([
        { severity: 'P2', title: 'Improve fallback handling' },
        { severity: 'P0', title: '[P0] Fix legal tail-cell collision' },
        { severity: 'P2', title: 'Preserve local storage state' },
      ]),
    ).toBe(
      'P0: 1 · P2: 2\nFix legal tail-cell collision\nFix fallback handling\nFix local storage state',
    );
  });

  it('marks the review fixed only after the matching fix turn succeeds', () => {
    const requestedAt = 200;
    const request = buildCodeReviewFixRequest(
      'Fix P0: 1 · P1: 0 · P2: 0',
      'Issue',
      'fix-request-1',
    );
    const message: UserMessageBody = {
      content: [{ type: 'paragraph', content: [{ type: 'text', text: request }] }],
      thinkLevel: 0,
    };
    const reviewTurn = createTurn({ id: 'review', statusMessageId: 'review-status' });
    const runningFixTurn = createTurn({
      id: 'fix',
      timestamp: requestedAt,
      message,
      wip: true,
    });

    expect(
      getDiffSummaryFixRunStatus(
        [
          reviewTurn,
          {
            ...runningFixTurn,
            userMessageTimestamp: requestedAt - 1,
            wip: false,
            turnResult: { statusCode: 'success' },
          },
        ],
        'review-status',
        requestedAt,
        'fix-request-1',
      ),
    ).toBe('not-started');
    expect(
      getDiffSummaryFixRunStatus(
        [reviewTurn, runningFixTurn],
        'review-status',
        requestedAt,
        'fix-request-1',
      ),
    ).toBe('running');
    expect(
      getDiffSummaryFixRunStatus(
        [reviewTurn, { ...runningFixTurn, wip: false, turnResult: { statusCode: 'success' } }],
        'review-status',
        requestedAt,
        'fix-request-1',
      ),
    ).toBe('succeeded');
    expect(
      getDiffSummaryFixRunStatus(
        [reviewTurn, { ...runningFixTurn, wip: false, turnResult: { statusCode: 'stop' } }],
        'review-status',
        requestedAt,
        'fix-request-1',
      ),
    ).toBe('stopped');
  });

  it('uses a 14px icon in the standard 24px IconButton for the review result toggle', () => {
    expect(DIFF_SUMMARY_REVIEW_TOGGLE_BUTTON_SIZE).toBe(24);
    expect(DIFF_SUMMARY_REVIEW_TOGGLE_ICON_SIZE).toBe(14);
    expect(DIFF_SUMMARY_REVIEW_TOGGLE_ICON_CLASS_NAME).toBe('text-black-clear-65-v2');
  });

});
