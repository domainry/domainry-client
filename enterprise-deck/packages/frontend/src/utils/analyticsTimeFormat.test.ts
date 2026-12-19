import { describe, expect, it } from 'vitest';
import {
  formatAnalyticsSeriesPointTime,
  getAnalyticsAxisRequiredChartWidth,
  getAnalyticsAxisVisibleIndices,
} from '@verdent/app-shared-ui';

describe('formatAnalyticsSeriesPointTime', () => {
  it('formats one-day points as 24-hour time with the viewer timezone', () => {
    const point = {
      timestamp: '2026-06-03T00:30:00.000Z',
      label: '00:30',
    };

    expect(
      formatAnalyticsSeriesPointTime(point, 'one_day', {
        locale: 'en-US',
        timeZone: 'America/Los_Angeles',
      }),
    ).toBe('17:30');
    expect(
      formatAnalyticsSeriesPointTime(point, 'one_day', {
        locale: 'en-US',
        timeZone: 'Asia/Shanghai',
      }),
    ).toBe('08:30');
  });

  it('formats longer ranges as compact numeric dates in the viewer timezone', () => {
    const point = {
      timestamp: '2026-06-03T00:30:00.000Z',
      label: 'Jun 3',
    };

    expect(
      formatAnalyticsSeriesPointTime(point, 'one_week', {
        locale: 'en-US',
        timeZone: 'America/Los_Angeles',
      }),
    ).toBe('06/02');
    expect(
      formatAnalyticsSeriesPointTime(point, 'one_week', {
        locale: 'en-US',
        timeZone: 'Asia/Shanghai',
      }),
    ).toBe('06/03');
  });

  it('includes a two-digit year for all-time points', () => {
    expect(
      formatAnalyticsSeriesPointTime(
        {
          timestamp: '2026-01-03T00:30:00.000Z',
          label: 'Jan 3',
        },
        'all',
        {
          locale: 'en-US',
          timeZone: 'America/Los_Angeles',
        },
      ),
    ).toBe('01/02/26');
  });

  it('does not localize chart labels through the active language', () => {
    expect(
      formatAnalyticsSeriesPointTime(
        {
          timestamp: '2026-06-03T00:30:00.000Z',
          label: 'Jun 3',
        },
        'one_week',
        {
          locale: 'zh-CN',
          timeZone: 'Asia/Shanghai',
        },
      ),
    ).toBe('06/03');
  });

  it('falls back to the API label when timestamp is absent or invalid', () => {
    expect(formatAnalyticsSeriesPointTime({ label: 'Mon' }, 'one_day')).toBe('Mon');
    expect(formatAnalyticsSeriesPointTime({ timestamp: 'not-a-date', label: 'Tue' }, 'one_week')).toBe('Tue');
  });
});

describe('getAnalyticsAxisVisibleIndices', () => {
  const labels = [
    '05/10/26',
    '05/11/26',
    '05/12/26',
    '05/13/26',
    '05/14/26',
    '05/15/26',
    '05/16/26',
    '05/17/26',
    '05/18/26',
    '05/19/26',
    '05/20/26',
    '05/21/26',
    '05/22/26',
    '05/23/26',
    '05/24/26',
    '05/25/26',
    '05/26/26',
    '05/27/26',
    '05/28/26',
    '05/29/26',
    '05/30/26',
    '05/31/26',
    '06/01/26',
    '06/02/26',
    '06/03/26',
    '06/04/26',
    '06/05/26',
    '06/06/26',
    '06/07/26',
    '06/08/26',
  ];

  it('keeps every label visible', () => {
    expect(getAnalyticsAxisVisibleIndices(labels)).toEqual(labels.map((_, index) => index));
  });

  it('returns no required chart width for a single label', () => {
    expect(getAnalyticsAxisRequiredChartWidth(['06/08/26'])).toBe(0);
  });

  it('calculates enough chart width to avoid label overlap', () => {
    expect(getAnalyticsAxisRequiredChartWidth(labels)).toBe(2668);
  });
});
