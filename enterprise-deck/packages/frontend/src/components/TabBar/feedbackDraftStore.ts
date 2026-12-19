import type { AttachedImage } from '@verdent/app-shared-ui';

export interface FeedbackDraft {
  content: string;
  images: AttachedImage[];
}

const MAX_FEEDBACK_DRAFT_SCOPES = 5;
const feedbackDrafts = new Map<string, FeedbackDraft>();

export const getFeedbackDraft = (scopeKey: string): FeedbackDraft | undefined => {
  return feedbackDrafts.get(scopeKey);
};

export const saveFeedbackDraft = (scopeKey: string, draft: FeedbackDraft | null): void => {
  feedbackDrafts.delete(scopeKey);
  if (!draft) return;
  feedbackDrafts.set(scopeKey, draft);
  if (feedbackDrafts.size <= MAX_FEEDBACK_DRAFT_SCOPES) return;
  const oldestScopeKey = feedbackDrafts.keys().next().value;
  if (oldestScopeKey) feedbackDrafts.delete(oldestScopeKey);
};
