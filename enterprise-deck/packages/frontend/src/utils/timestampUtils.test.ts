import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatChatDateDivider, isSameLocalDay } from './timestampUtils';

describe('isSameLocalDay', () => {
  it('returns true for two timestamps within the same local day', () => {
    const a = new Date(2026, 5, 15, 0, 1).getTime();
    const b = new Date(2026, 5, 15, 23, 59).getTime();
    expect(isSameLocalDay(a, b)).toBe(true);
  });

  it('returns false across a day boundary', () => {
    const a = new Date(2026, 5, 15, 23, 59).getTime();
    const b = new Date(2026, 5, 16, 0, 1).getTime();
    expect(isSameLocalDay(a, b)).toBe(false);
  });
});

describe('formatChatDateDivider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Fix "now" to 2026-06-15 12:00 local time.
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows only HH:mm for today', () => {
    expect(formatChatDateDivider(new Date(2026, 5, 15, 10, 45).getTime())).toBe('10:45');
  });

  it('prefixes yesterday with a label', () => {
    const label = formatChatDateDivider(new Date(2026, 5, 14, 9, 5).getTime());
    expect(label).toMatch(/09:05$/);
    expect(label).not.toBe('09:05');
  });

  it('shows MM-DD HH:mm for an earlier day this year', () => {
    expect(formatChatDateDivider(new Date(2026, 0, 3, 8, 30).getTime())).toBe('01-03 08:30');
  });

  it('shows YYYY-MM-DD HH:mm for a different year', () => {
    expect(formatChatDateDivider(new Date(2024, 7, 11, 16, 20).getTime())).toBe(
      '2024-08-11 16:20',
    );
  });
});
