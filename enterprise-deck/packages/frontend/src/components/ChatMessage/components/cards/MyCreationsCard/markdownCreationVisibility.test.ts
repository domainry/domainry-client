import type { UserMessageBody, UserMessageContent } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { collectTurnTouchedFilePaths } from '@/utils/agentWorkingTree/touchedFilePaths';
import {
  buildVisibleMarkdownDiffArtifacts,
  shouldShowMarkdownDiffArtifact,
} from './markdownCreationVisibility';

function userMessage(...content: UserMessageContent[]): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content }],
    thinkLevel: 0,
  } as UserMessageBody;
}

describe('shouldShowMarkdownDiffArtifact', () => {
  it.each(['AGENTS.md', 'README.md', '.agents/changes/review.md', '.github/pull_request.md'])(
    'hides unrequested project support markdown: %s',
    filePath => {
      expect(shouldShowMarkdownDiffArtifact(filePath, userMessage({ type: 'text', text: 'Build the app' }))).toBe(false);
    },
  );

  it('keeps ordinary markdown deliverables visible', () => {
    expect(
      shouldShowMarkdownDiffArtifact(
        'outputs/customer-research-report.md',
        userMessage({ type: 'text', text: 'Create a customer research report' }),
      ),
    ).toBe(true);
  });

  it.each([
    ['Please update AGENTS.md', 'AGENTS.md'],
    ['Please improve the README', 'README.md'],
  ])('shows a support file explicitly named in user text', (text, filePath) => {
    expect(
      shouldShowMarkdownDiffArtifact(filePath, userMessage({ type: 'text', text })),
    ).toBe(true);
  });

  it('shows a support file explicitly mentioned by path', () => {
    expect(
      shouldShowMarkdownDiffArtifact(
        '.agents/changes/review.md',
        userMessage({
          type: 'mention',
          subtype: 'fs',
          name: 'review.md',
          path: '/workspace/.agents/changes/review.md',
        }),
      ),
    ).toBe(true);
  });

  it('reads both command name and command content as explicit text requests', () => {
    expect(
      shouldShowMarkdownDiffArtifact(
        'AGENTS.md',
        userMessage({ type: 'command', command: '/review', content: 'AGENTS.md' }),
      ),
    ).toBe(true);
    expect(
      shouldShowMarkdownDiffArtifact(
        'README.md',
        userMessage({ type: 'command', command: 'README.md' }),
      ),
    ).toBe(true);
  });

  it.each(['my-readme.md', 'README.md.bak', 'my-agents.md', 'AGENTS.md.bak'])(
    'does not treat a filename substring as an explicit request: %s',
    text => {
      const filePath = text.toLowerCase().includes('readme') ? 'README.md' : 'AGENTS.md';
      expect(
        shouldShowMarkdownDiffArtifact(filePath, userMessage({ type: 'text', text })),
      ).toBe(false);
    },
  );

  it('does not let a structured path mention unlock a same-named file elsewhere', () => {
    const message = userMessage({
      type: 'mention',
      subtype: 'fs',
      name: 'README.md',
      path: '/workspace/packages/foo/README.md',
    });

    expect(shouldShowMarkdownDiffArtifact('packages/foo/README.md', message)).toBe(true);
    expect(shouldShowMarkdownDiffArtifact('packages/bar/README.md', message)).toBe(false);
  });

  it('ignores arbitrary mention names without a file path', () => {
    expect(
      shouldShowMarkdownDiffArtifact(
        'README.md',
        userMessage({
          type: 'mention',
          subtype: 'skill',
          skillId: 'readme-helper',
          name: 'README.md',
          description: 'Documentation helper',
        }),
      ),
    ).toBe(false);
  });

  it('matches normalized absolute and relative structured mention paths', () => {
    expect(
      shouldShowMarkdownDiffArtifact(
        'packages/foo/README.md',
        userMessage({
          type: 'mention',
          subtype: 'conflict',
          name: 'README.md',
          path: 'C:\\workspace\\packages\\foo\\README.md',
        }),
      ),
    ).toBe(true);
  });
});

describe('buildVisibleMarkdownDiffArtifacts', () => {
  it('keeps ordinary and explicitly requested Markdown while hiding support files', () => {
    expect(
      buildVisibleMarkdownDiffArtifacts(
        [
          { path: 'README.md', status: 'M' },
          { path: 'AGENTS.md', status: 'M' },
          { path: 'outputs/report.md', status: 'A' },
          { path: '.agents/changes/requested.md', status: 'A' },
          { path: 'deleted.md', status: 'D' },
          { path: 'notes.txt', status: 'A' },
        ],
        userMessage({ type: 'text', text: 'Please create .agents/changes/requested.md' }),
      ),
    ).toEqual([
      { path: 'outputs/report.md', category: 'Documents' },
      { path: '.agents/changes/requested.md', category: 'Documents' },
    ]);
  });

  // Regression: concurrent sessions share one workspace shadow git, so a turn's
  // diff range can span another session's commits.
  it('drops Markdown written by a concurrent session in the same workspace', () => {
    const files = [
      { path: 'EU_AI_Act_memo.md', status: 'A' },
      { path: 'Northstar_Cloud_Q2_2026_Board_Review.md', status: 'A' },
    ];
    const touched = collectTurnTouchedFilePaths([
      {
        type: 'toolCall',
        id: 'call-1',
        toolName: 'file_write',
        toolInput: { file_path: 'D:\\111\\EU_AI_Act_memo.md' },
      },
    ]);

    expect(buildVisibleMarkdownDiffArtifacts(files, null, touched)).toEqual([
      { path: 'EU_AI_Act_memo.md', category: 'Documents' },
    ]);
  });

  it('matches Windows absolute tool paths against workspace-relative diff paths', () => {
    expect(
      buildVisibleMarkdownDiffArtifacts([{ path: 'outputs/Report.md', status: 'A' }], null, [
        'D:\\111\\Outputs\\Report.md',
      ]),
    ).toEqual([{ path: 'outputs/Report.md', category: 'Documents' }]);
  });

  it('does not attribute workspace Markdown to a turn with no file writes', () => {
    expect(
      buildVisibleMarkdownDiffArtifacts([{ path: 'outputs/report.md', status: 'A' }], null, []),
    ).toEqual([]);
  });

  it('attributes Markdown paths embedded in apply_patch input', () => {
    const touched = collectTurnTouchedFilePaths([
      {
        type: 'toolCall',
        id: 'call-1',
        toolName: 'apply_patch',
        toolInput: {
          input: [
            '*** Begin Patch',
            '*** Add File: outputs/report.md',
            '+Report',
            '*** Update File: notes/summary.md',
            '@@',
            '-Old',
            '+New',
            '*** End Patch',
          ].join('\n'),
        },
      },
    ]);

    expect(
      buildVisibleMarkdownDiffArtifacts(
        [
          { path: 'outputs/report.md', status: 'A' },
          { path: 'notes/summary.md', status: 'M' },
          { path: 'other-session.md', status: 'A' },
        ],
        null,
        touched,
      ),
    ).toEqual([
      { path: 'outputs/report.md', category: 'Documents' },
      { path: 'notes/summary.md', category: 'Documents' },
    ]);
  });

  it('keeps legacy diff behavior when a write tool path cannot be resolved', () => {
    const touched = collectTurnTouchedFilePaths([
      {
        type: 'toolCall',
        id: 'call-1',
        toolName: 'apply_patch',
        toolInput: { input: 'malformed patch' },
      },
    ]);

    expect(touched).toBeUndefined();
    expect(
      buildVisibleMarkdownDiffArtifacts(
        [{ path: 'outputs/report.md', status: 'A' }],
        null,
        touched,
      ),
    ).toEqual([{ path: 'outputs/report.md', category: 'Documents' }]);
  });

  it('keeps legacy diff behavior when turn attribution is unavailable', () => {
    expect(
      buildVisibleMarkdownDiffArtifacts([{ path: 'outputs/report.md', status: 'A' }], null),
    ).toEqual([{ path: 'outputs/report.md', category: 'Documents' }]);
  });

  it('attributes subagent writes to the parent turn', () => {
    const touched = collectTurnTouchedFilePaths([
      {
        type: 'toolCall',
        id: 'call-1',
        toolName: 'spawn_subagent',
        toolInput: {},
        childTree: {
          messages: [
            {
              type: 'toolCall',
              id: 'call-2',
              toolName: 'file_write',
              toolInput: { file_path: '/repo/outputs/report.md' },
            },
          ],
        },
      },
    ]);

    expect(
      buildVisibleMarkdownDiffArtifacts(
        [
          { path: 'outputs/report.md', status: 'A' },
          { path: 'other-session.md', status: 'A' },
        ],
        null,
        touched,
      ),
    ).toEqual([{ path: 'outputs/report.md', category: 'Documents' }]);
  });
});
