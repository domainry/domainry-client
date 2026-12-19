interface FeedbackBackspaceState {
  key: string;
  isComposing: boolean;
  value: string;
  selectionStart: number | null;
  selectionEnd: number | null;
}

export function shouldRemoveLastFeedbackAttachment({
  key,
  isComposing,
  value,
  selectionStart,
  selectionEnd,
}: FeedbackBackspaceState): boolean {
  return (
    key === 'Backspace' &&
    !isComposing &&
    value.length === 0 &&
    selectionStart === 0 &&
    selectionEnd === 0
  );
}
