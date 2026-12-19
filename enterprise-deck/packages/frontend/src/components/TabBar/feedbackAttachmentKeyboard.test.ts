import { describe, expect, it } from 'vitest';

import { shouldRemoveLastFeedbackAttachment } from './feedbackAttachmentKeyboard';

const emptyBackspace = {
  key: 'Backspace',
  isComposing: false,
  value: '',
  selectionStart: 0,
  selectionEnd: 0,
};

describe('shouldRemoveLastFeedbackAttachment', () => {
  it('removes an attachment when backspace is pressed in an empty textarea', () => {
    expect(shouldRemoveLastFeedbackAttachment(emptyBackspace)).toBe(true);
  });

  it('keeps attachments while the textarea still contains text', () => {
    expect(
      shouldRemoveLastFeedbackAttachment({
        ...emptyBackspace,
        value: 'a',
        selectionStart: 1,
        selectionEnd: 1,
      }),
    ).toBe(false);
  });

  it('does not remove attachments while an IME composition is active', () => {
    expect(
      shouldRemoveLastFeedbackAttachment({ ...emptyBackspace, isComposing: true }),
    ).toBe(false);
  });

  it('does not treat other keys as attachment deletion', () => {
    expect(shouldRemoveLastFeedbackAttachment({ ...emptyBackspace, key: 'Delete' })).toBe(
      false,
    );
  });
});
