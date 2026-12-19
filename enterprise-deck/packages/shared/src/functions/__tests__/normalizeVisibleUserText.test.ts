import { describe, expect, it } from 'vitest';

import {
  extractCodeReviewFixRequestId,
  getUserNotificationPrefix,
  isCodeReviewFixRequestText,
  isRuntimeOnlyUserText,
  normalizeVisibleUserText,
  stripUserNotificationPrefix,
} from '../normalizeVisibleUserText.js';

describe('normalizeVisibleUserText', () => {
  it('strips manager orchestration system notification blocks', () => {
    expect(
      normalizeVisibleUserText(
        'visible\n<system-notification>hidden detail</system-notification>\nend',
      ),
    ).toBe('visible\nend');
  });

  it('strips trailing reply format instruction', () => {
    expect(
      normalizeVisibleUserText('visible prompt\n---\n[Reply Format Required]\nhidden schema'),
    ).toBe('visible prompt');
    expect(
      normalizeVisibleUserText('visible prompt --- [Reply Format Required] hidden schema'),
    ).toBe('visible prompt');
  });

  it('keeps Knowledge replacement text visible without acceptance protocol markers', () => {
    expect(
      normalizeVisibleUserText(
        '   Knowledge  block[KNOWLEDGE_REPLACEMENT]Final draft text.[/KNOWLEDGE_REPLACEMENT]',
      ),
    ).toBe('Final draft text.');
    expect(
      normalizeVisibleUserText(
        'Replace with [KNOWLEDGE_REPLACEMENT]Final draft text.[/KNOWLEDGE_REPLACEMENT]',
      ),
    ).toBe('Replace with Final draft text.');
  });

  it('keeps the hidden code review fix request identity out of visible text', () => {
    const text =
      'P1: 1\nFix coordinate labels\n---\n[Reply Format Required]\nCode Review Fix Request: fix-request-1\nHidden details';
    expect(isCodeReviewFixRequestText(text)).toBe(true);
    expect(extractCodeReviewFixRequestId(text)).toBe('fix-request-1');
    expect(normalizeVisibleUserText(text)).toBe('P1: 1\nFix coordinate labels');
  });

  it('does not classify a generic reply-format envelope as a code review fix', () => {
    const managerTask =
      'Build the requested page\n---\n[Reply Format Required]\nYour reply MUST have two parts:';
    expect(isCodeReviewFixRequestText(managerTask)).toBe(false);
    expect(extractCodeReviewFixRequestId(managerTask)).toBeNull();
    expect(normalizeVisibleUserText(managerTask)).toBe('Build the requested page');
  });

  it('recognizes legacy code review fix instructions without a request id', () => {
    const legacyFix =
      'P1: 1\nFix coordinate labels\n---\n[Reply Format Required]\nFix the following selected code review issues:\n\nTitle: hidden detail';
    expect(isCodeReviewFixRequestText(legacyFix)).toBe(true);
    expect(extractCodeReviewFixRequestId(legacyFix)).toBeNull();
  });

  it('hides notification messages', () => {
    expect(
      normalizeVisibleUserText(
        '[Task Notification] Task "task-1" (project: Demo) completed successfully\n[Session prompt]: hidden',
      ),
    ).toBe('');
    expect(
      normalizeVisibleUserText('[Memory Import Notification] Memory onboarding was confirmed.'),
    ).toBe('');
  });

  it('detects and strips notification prefixes', () => {
    expect(getUserNotificationPrefix('[Memory Import Notification] done')).toBe(
      '[Memory Import Notification]',
    );
    expect(stripUserNotificationPrefix('[Memory Import Notification] done')).toBe('done');
  });

  it('hides runtime-only user text', () => {
    expect(isRuntimeOnlyUserText('<verdent-env>hidden')).toBe(true);
    expect(isRuntimeOnlyUserText('<system-reminder>hidden')).toBe(true);
    expect(isRuntimeOnlyUserText('prefix\n# STRUCTURED CONTEXT\nhidden')).toBe(true);
    expect(isRuntimeOnlyUserText('visible user input')).toBe(false);
  });

  it('strips xml gateway header and keeps the body', () => {
    expect(
      normalizeVisibleUserText(
        [
          '<Gateway>',
          'Channel Name: slack',
          'Sender: user-a',
          'Target: channel-a',
          'Conversation: slack:channel-a',
          '</Gateway>',
          'visible body',
        ].join('\n'),
      ),
    ).toBe('visible body');
  });

  it('strips legacy gateway header and keeps the body', () => {
    expect(
      normalizeVisibleUserText(
        ['[Gateway slack]', 'Sender: user-a', 'Target: channel-a', '', 'visible body'].join('\n'),
      ),
    ).toBe('visible body');
  });

  it('treats gateway empty placeholder as empty text', () => {
    expect(
      normalizeVisibleUserText(
        [
          '<Gateway>',
          'Channel Name: slack',
          'Sender: user-a',
          'Target: channel-a',
          '</Gateway>',
          '(empty message)',
        ].join('\n'),
      ),
    ).toBe('');
  });
});
