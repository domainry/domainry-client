import { afterEach, describe, expect, it } from 'vitest';

import { getFeedbackDraft, saveFeedbackDraft } from './feedbackDraftStore';

const SCOPE_A = 'worker:cloud:1:session-a';
const SCOPE_B = 'worker:cloud:1:session-b';

afterEach(() => {
  saveFeedbackDraft(SCOPE_A, null);
  saveFeedbackDraft(SCOPE_B, null);
});

describe('feedbackDraftStore', () => {
  it('keeps drafts isolated by feedback scope', () => {
    saveFeedbackDraft(SCOPE_A, { content: 'draft a', images: [] });
    saveFeedbackDraft(SCOPE_B, { content: 'draft b', images: [] });

    expect(getFeedbackDraft(SCOPE_A)?.content).toBe('draft a');
    expect(getFeedbackDraft(SCOPE_B)?.content).toBe('draft b');
  });
});
