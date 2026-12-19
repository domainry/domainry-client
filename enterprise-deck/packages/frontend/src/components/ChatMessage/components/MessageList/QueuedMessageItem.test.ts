import { describe, expect, it } from 'vitest';

import { shouldShowQueuedMessageUnsentDot } from './queuedMessageDot';

describe('shouldShowQueuedMessageUnsentDot', () => {
  it('does not show the red dot for normal pending or sending queue states', () => {
    expect(shouldShowQueuedMessageUnsentDot('pending', true, false)).toBe(false);
    expect(shouldShowQueuedMessageUnsentDot('sending', true, false)).toBe(false);
  });

  it('shows the red dot only for failed queue items after pickup is idle', () => {
    expect(shouldShowQueuedMessageUnsentDot('failed', true, false)).toBe(true);
    expect(shouldShowQueuedMessageUnsentDot('failed', false, false)).toBe(false);
    expect(shouldShowQueuedMessageUnsentDot('failed', true, true)).toBe(false);
  });
});
