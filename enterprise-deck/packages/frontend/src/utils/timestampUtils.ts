/**
 * Utility functions for consistent timestamp handling in the frontend
 */
import { t, plural } from '@lingui/core/macro';
import dayjs from 'dayjs';

/**
 * Formats a timestamp for display to users
 * @param timestamp - The timestamp string from database or Date object
 * @returns Localized time string
 */
export function formatForDisplay(timestamp: string | Date): string {
  const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
  return date.toLocaleTimeString();
}

/**
 * Formats a timestamp with full date and time for display
 * @param timestamp - The timestamp string from database or Date object
 * @returns Localized date and time string
 */
export function formatFullDateTime(timestamp: string | Date): string {
  const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
  return date.toLocaleString();
}

/**
 * Formats the distance between a timestamp and now
 * @param date - The date to compare
 * @returns Human-readable time distance
 */
export function formatDistanceToNow(date: Date | string): string {
  const now = dayjs();
  const targetDate = dayjs(date);
  const diffMs = now.valueOf() - targetDate.valueOf();
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  // 相对时间格式（7天内）
  if (minutes < 1) return t`Just now`;
  if (minutes < 60) return plural(minutes, { one: '# min ago', other: '# mins ago' });
  if (hours < 24) return plural(hours, { one: '# hour ago', other: '# hours ago' });
  if (days < 7) return plural(days, { one: '# day ago', other: '# days ago' });

  // 绝对时间格式（7天以上）
  const currentYear = now.year();
  const targetYear = targetDate.year();

  if (currentYear === targetYear) {
    // 和目前的年一样 - Aug 12
    return targetDate.format('MMM D');
  } else {
    // 不和当前年一样 - Aug 11, 2024
    return targetDate.format('MMM D, YYYY');
  }
}

/**
 * Formats the time since last activity in compact relative style.
 * Uses s / min / hours / day dimensions, with a "long time ago" cap.
 * @param date - The date of last activity
 * @returns Compact relative time string
 */
export function formatLastActivityTime(date: Date | string): string {
  const now = dayjs();
  const targetDate = dayjs(date);
  const diffMs = now.valueOf() - targetDate.valueOf();
  const seconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return t`Just now`;
  if (minutes < 60) return plural(minutes, { one: '# min ago', other: '# mins ago' });
  if (hours < 24) return plural(hours, { one: '# hour ago', other: '# hours ago' });
  if (days < 30) return plural(days, { one: '# day ago', other: '# days ago' });
  return t`A long time ago`;
}

/**
 * Checks whether two epoch-millisecond timestamps fall on the same local day.
 * @param aMs - First timestamp in milliseconds
 * @param bMs - Second timestamp in milliseconds
 * @returns boolean indicating if both are within the same local calendar day
 */
export function isSameLocalDay(aMs: number, bMs: number): boolean {
  return dayjs(aMs).isSame(dayjs(bMs), 'day');
}

/**
 * Formats a chat feed cross-day divider label, Feishu-style.
 * - Today: `HH:mm`
 * - Yesterday: `昨天 HH:mm`
 * - Earlier this year: `MM-DD HH:mm`
 * - Different year: `YYYY-MM-DD HH:mm`
 * @param ts - Timestamp in milliseconds
 * @returns Localized divider label
 */
export function formatChatDateDivider(ts: number): string {
  const target = dayjs(ts);
  const now = dayjs();
  const time = target.format('HH:mm');

  if (target.isSame(now, 'day')) {
    return time;
  }
  if (target.isSame(now.subtract(1, 'day'), 'day')) {
    return `${t`Yesterday`} ${time}`;
  }
  if (target.isSame(now, 'year')) {
    return target.format('MM-DD HH:mm');
  }
  return target.format('YYYY-MM-DD HH:mm');
}

/**
 * Parses a database timestamp string to a Date object
 * SQLite DATETIME stores timestamps without timezone info, but they are in UTC
 * @param timestamp - The timestamp string from database or Date object
 * @returns Date object
 */
export function parseTimestamp(timestamp: string | Date): Date {
  if (timestamp instanceof Date) {
    return timestamp;
  }

  // SQLite DATETIME format: "YYYY-MM-DD HH:MM:SS" or "YYYY-MM-DD HH:MM:SS.SSS"
  // These are stored in UTC but without timezone indicator
  const sqliteDateTimeRegex = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{3})?$/;

  if (sqliteDateTimeRegex.test(timestamp)) {
    // This is a SQLite timestamp in UTC, convert to ISO format with Z suffix
    return new Date(`${timestamp.replace(' ', 'T')}Z`);
  }

  // For ISO strings and other formats, parse normally
  return new Date(timestamp);
}

/**
 * Checks if a timestamp is valid
 * @param timestamp - The timestamp to validate
 * @returns boolean indicating if the timestamp is valid
 */
export function isValidTimestamp(timestamp: string | Date | null | undefined): boolean {
  if (!timestamp) return false;
  const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
  return !isNaN(date.getTime());
}

/**
 * Gets the time difference between two timestamps
 * @param start - Start timestamp
 * @param end - End timestamp (defaults to current time)
 * @returns Duration in milliseconds
 */
export function getTimeDifference(start: string | Date, end: string | Date = new Date()): number {
  const startDate = typeof start === 'string' ? parseTimestamp(start) : start;
  const endDate = typeof end === 'string' ? parseTimestamp(end) : end;
  return endDate.getTime() - startDate.getTime();
}

/**
 * Formats a duration in milliseconds to a human-readable string
 * @param ms - Duration in milliseconds
 * @returns Human-readable duration string
 */
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    const remainingHours = hours % 24;
    return t`${days}d ${remainingHours}h`;
  } else if (hours > 0) {
    const remainingMinutes = minutes % 60;
    return t`${hours}h ${remainingMinutes}m`;
  } else if (minutes > 0) {
    const remainingSeconds = seconds % 60;
    return t`${minutes}m ${remainingSeconds}s`;
  } else {
    return t`${seconds}s`;
  }
}

/**
 * Formats a timestamp for sorting/comparison
 * @param timestamp - The timestamp to format
 * @returns ISO string for consistent sorting
 */
export function formatForSorting(timestamp: string | Date): string {
  const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
  return date.toISOString();
}
