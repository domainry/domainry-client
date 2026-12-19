import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkbenchModel } from '../../WorkbenchModel';

const mocks = vi.hoisted(() => ({
  usageReport: vi.fn(),
  quotaSummary: vi.fn(),
}));

vi.mock('@verdent/design/icons', () => ({
  AccountIcon: () => <span data-icon='account' />,
  ArrowRotateCwIcon: () => <span data-icon='refresh' />,
  ChatDotsIcon: () => <span data-icon='chats' />,
  CreditsIcon: () => <span data-icon='credits' />,
  ModelsIcon: () => <span data-icon='models' />,
}));

vi.mock('@verdent/design/v2', () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(' '),
}));

vi.mock('../../../../services/IPCService', () => ({
  ipcService: {
    enterprise: {
      usageReport: mocks.usageReport,
      quotaSummary: mocks.quotaSummary,
    },
  },
}));

import { buildTokenChartPoints, UsageReportView } from './UsageReportView';

function report(rangeDays: 7 | 30) {
  return {
    generatedAt: Date.now(),
    rangeDays,
    identity: {
      origin: 'https://enterprise.example.com',
      status: 'signed_in' as const,
      workspaceId: 'workspace-1',
      user: { userId: 'user-1', name: 'Bin Pan', email: 'bin@example.com' },
      roles: [{ key: 'member', label: 'Member' }],
      permissions: ['enterprise.usage.read'],
    },
    summary: {
      sessions: 2,
      messages: 5,
      toolCalls: 3,
      skillCalls: 1,
      localTokens: 4_000,
      rangeTokens: 1_000,
      peakDayTokens: 700,
      currentStreakDays: 2,
      longestStreakDays: 5,
      longestTask: { sessionId: 'chat-1', name: 'Build report', tokens: 700 },
    },
    daily: [
      { day: '2026-10-26', tokens: 300, messages: 2, toolCalls: 1, skillCalls: 0 },
      { day: '2026-10-27', tokens: 700, messages: 3, toolCalls: 2, skillCalls: 1 },
    ],
    topChats: [
      {
        sessionId: 'chat-1',
        name: 'Build report',
        projectName: 'Deck project',
        tokens: 700,
        messages: 3,
        toolCalls: 2,
        lastActiveAt: Date.now(),
      },
    ],
    tools: [{ key: 'bash', label: 'bash', count: 2, tokens: 0 }],
    skills: [{ key: 'pdf', label: 'pdf', count: 1, tokens: 0 }],
    models: [{ key: 'local-model', label: 'local-model', count: 5, tokens: 1_000 }],
    surfaces: [{ key: 'Projects', label: 'Projects', count: 5, tokens: 1_000 }],
    enterprise: {
      available: true,
      requests: 2,
      totalTokens: 2_000,
      inputTokens: 1_200,
      outputTokens: 600,
      cacheTokens: 200,
      chargedCreditUnits: 2_000_000,
      daily: [
        { day: '2026-10-26', tokens: 800, requests: 1, chargedCreditUnits: 800_000 },
        { day: '2026-10-27', tokens: 1_200, requests: 1, chargedCreditUnits: 1_200_000 },
      ],
      models: [{ key: 'enterprise-model', label: 'enterprise-model', count: 2, tokens: 2_000 }],
    },
  };
}

describe('UsageReportView', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.load('en', {});
    i18n.activate('en');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.usageReport.mockImplementation(async (rangeDays: 7 | 30) => report(rangeDays));
    mocks.quotaSummary.mockResolvedValue({ models: [] });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  async function renderReport() {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <UsageReportView route={{ kind: 'usage-report' }} model={{} as WorkbenchModel} />
        </I18nProvider>,
      );
    });
  }

  it('renders every requested report capability without an account block or large page heading', async () => {
    await renderReport();

    expect(container.textContent).not.toContain('Bin Pan');
    expect(container.textContent).not.toContain('bin@example.com');
    expect(container.textContent).toContain('Lifetime tokens');
    expect(container.textContent).toContain('Token trend');
    expect(container.textContent).toContain('Activity map');
    expect(container.textContent).toContain('Activity by feature');
    expect(container.textContent).toContain('Enterprise quota');
    expect(container.textContent).toContain('Top chats');
    expect(container.textContent).toContain('Models');
    expect(container.textContent).toContain('Surfaces');
    expect(container.textContent).toContain('Tool activity');
    expect(container.textContent).toContain('Skills used');
    expect(container.querySelector('h1')).toBeNull();
  });

  it('reloads all report data when switching between 30 and 7 days', async () => {
    await renderReport();
    const sevenDays = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === '7 days',
    );

    await act(async () => sevenDays?.click());

    expect(mocks.usageReport).toHaveBeenLastCalledWith(7);
    expect(mocks.quotaSummary).toHaveBeenCalledTimes(2);
  });

  it('refreshes both usage and quota data from the report controls', async () => {
    await renderReport();

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Refresh usage report"]')
        ?.click();
    });

    expect(mocks.usageReport).toHaveBeenCalledTimes(2);
    expect(mocks.quotaSummary).toHaveBeenCalledTimes(2);
  });

  it('builds daily, weekly, and cumulative token series deterministically', () => {
    const daily = [
      { day: '2026-10-20', tokens: 10 },
      { day: '2026-10-21', tokens: 20 },
      { day: '2026-10-22', tokens: 30 },
    ];

    expect(buildTokenChartPoints(daily, 'daily').map(point => point.value)).toEqual([10, 20, 30]);
    expect(buildTokenChartPoints(daily, 'weekly').map(point => point.value)).toEqual([60]);
    expect(buildTokenChartPoints(daily, 'cumulative').map(point => point.value)).toEqual([
      10, 30, 60,
    ]);
  });
});
