import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import {
  AccountIcon,
  ArrowRotateCwIcon,
  ChatDotsIcon,
  CreditsIcon,
  ModelsIcon,
} from '@verdent/design/icons';
import { cn } from '@verdent/design/v2';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { ipcService } from '../../../../services/IPCService';
import type { MainRouteView } from '../../types';

type UsageReport = Awaited<ReturnType<typeof ipcService.enterprise.usageReport>>;
type QuotaSummary = Awaited<ReturnType<typeof ipcService.enterprise.quotaSummary>>;
type RankedItem = UsageReport['tools'][number];
type ChartMode = 'daily' | 'weekly' | 'cumulative';

interface ChartPoint {
  label: string;
  value: number;
}

const compactNumber = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const integerNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

function formatCompact(value: number): string {
  return compactNumber.format(value);
}

function formatCredits(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(value / 1_000_000);
}

function formatDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
    new Date(year, month - 1, date),
  );
}

export function buildTokenChartPoints(
  daily: Array<{ day: string; tokens: number }>,
  mode: ChartMode,
): ChartPoint[] {
  if (mode === 'cumulative') {
    let total = 0;
    return daily.map(point => {
      total += point.tokens;
      return { label: formatDay(point.day), value: total };
    });
  }
  if (mode === 'weekly') {
    const points: ChartPoint[] = [];
    for (let index = 0; index < daily.length; index += 7) {
      const bucket = daily.slice(index, index + 7);
      points.push({
        label: `${formatDay(bucket[0].day)}–${formatDay(bucket.at(-1)?.day ?? bucket[0].day)}`,
        value: bucket.reduce((sum, point) => sum + point.tokens, 0),
      });
    }
    return points;
  }
  return daily.map(point => ({ label: formatDay(point.day), value: point.tokens }));
}

function SegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className='flex items-center gap-0.5 rounded-[7px] bg-black-clear-4-v2 p-0.5'>
      {options.map(option => (
        <button
          key={option.value}
          type='button'
          aria-pressed={value === option.value}
          className={cn(
            'h-6 rounded-[5px] px-2.5 text-[11px] leading-4 transition-colors',
            value === option.value
              ? 'bg-background-deck-overlay-modal-v2 text-black-clear-85-v2 shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
              : 'text-black-clear-45-v2 hover:text-black-clear-65-v2',
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className='min-w-0 border-l border-black-clear-8-v2 pl-3 first:border-l-0 first:pl-0'>
      <div className='text-[10px] font-medium uppercase leading-4 tracking-[0.05em] text-black-clear-45-v2'>
        {label}
      </div>
      <div className='mt-0.5 truncate text-[20px] font-semibold leading-7 tabular-nums text-black-clear-85-v2'>
        {value}
      </div>
      <div className='truncate text-[10px] leading-4 text-black-clear-45-v2'>{detail}</div>
    </div>
  );
}

function Panel({
  title,
  detail,
  action,
  children,
  className,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn('rounded-[10px] border border-black-clear-8-v2 bg-black-clear-2-v2', className)}
    >
      <div className='flex min-h-11 items-center justify-between gap-3 border-b border-black-clear-6-v2 px-4 py-2'>
        <div className='min-w-0'>
          <h2 className='text-[13px] font-medium leading-5 text-black-clear-85-v2'>{title}</h2>
          {detail ? (
            <p className='truncate text-[10px] leading-4 text-black-clear-45-v2'>{detail}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function TokenChart({ points }: { points: ChartPoint[] }) {
  const width = 720;
  const height = 188;
  const padding = { left: 38, right: 14, top: 16, bottom: 30 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const max = Math.max(1, ...points.map(point => point.value));
  const coordinates = points.map((point, index) => ({
    x:
      padding.left +
      (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth),
    y: padding.top + plotHeight - (point.value / max) * plotHeight,
  }));
  const line = coordinates.map(point => `${point.x},${point.y}`).join(' ');
  const area = coordinates.length
    ? `${padding.left},${padding.top + plotHeight} ${line} ${coordinates.at(-1)?.x},${padding.top + plotHeight}`
    : '';
  const labelIndexes = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);

  return (
    <div className='relative h-[188px] w-full' role='img' aria-label={t`Token usage trend`}>
      <svg viewBox={`0 0 ${width} ${height}`} className='h-full w-full overflow-visible'>
        <defs>
          <linearGradient id='usage-report-area' x1='0' x2='0' y1='0' y2='1'>
            <stop offset='0%' stopColor='var(--color-button-solid-brand-v2)' stopOpacity='0.24' />
            <stop offset='100%' stopColor='var(--color-button-solid-brand-v2)' stopOpacity='0' />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map(ratio => {
          const y = padding.top + plotHeight * ratio;
          return (
            <g key={ratio}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke='currentColor'
                className='text-black-clear-6-v2'
              />
              <text
                x={padding.left - 7}
                y={y + 3}
                textAnchor='end'
                className='fill-black-clear-45-v2 text-[9px]'
              >
                {formatCompact(max * (1 - ratio))}
              </text>
            </g>
          );
        })}
        {area ? <polygon points={area} fill='url(#usage-report-area)' /> : null}
        {line ? (
          <polyline
            points={line}
            fill='none'
            stroke='var(--color-button-solid-brand-v2)'
            strokeWidth='2'
            strokeLinejoin='round'
            strokeLinecap='round'
          />
        ) : null}
        {coordinates.map((point, index) => (
          <circle
            key={`${point.x}-${point.y}`}
            cx={point.x}
            cy={point.y}
            r='2.5'
            fill='var(--color-button-solid-brand-v2)'
          >
            <title>{`${points[index].label}: ${integerNumber.format(points[index].value)} tokens`}</title>
          </circle>
        ))}
        {points.map((point, index) =>
          labelIndexes.has(index) ? (
            <text
              key={point.label}
              x={coordinates[index]?.x ?? padding.left}
              y={height - 8}
              textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
              className='fill-black-clear-45-v2 text-[9px]'
            >
              {point.label}
            </text>
          ) : null,
        )}
      </svg>
      {points.every(point => point.value === 0) ? (
        <div className='pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-black-clear-45-v2'>
          <Trans>No token usage in this range</Trans>
        </div>
      ) : null}
    </div>
  );
}

function FeatureActivity({ daily }: { daily: UsageReport['daily'] }) {
  const series = [
    { key: 'messages' as const, label: t`Messages`, color: 'bg-button-solid-brand-v2' },
    { key: 'toolCalls' as const, label: t`Tool calls`, color: 'bg-status-success-success-v2' },
    { key: 'skillCalls' as const, label: t`Skill calls`, color: 'bg-status-warning-warning-v2' },
  ];
  const max = Math.max(1, ...daily.flatMap(point => series.map(item => point[item.key])));
  return (
    <div className='px-4 pb-4 pt-3'>
      <div className='mb-3 flex flex-wrap items-center gap-3'>
        {series.map(item => (
          <span
            key={item.key}
            className='flex items-center gap-1.5 text-[10px] text-black-clear-45-v2'
          >
            <span className={cn('size-2 rounded-[2px]', item.color)} />
            {item.label}
          </span>
        ))}
      </div>
      <div className='flex h-[118px] items-end gap-1' aria-label={t`Activity by feature`}>
        {daily.map(point => (
          <div
            key={point.day}
            className='group flex min-w-0 flex-1 items-end justify-center gap-px'
            title={`${formatDay(point.day)} · ${point.messages} messages · ${point.toolCalls} tools · ${point.skillCalls} skills`}
          >
            {series.map(item => (
              <span
                key={item.key}
                className={cn(
                  'min-h-px w-[28%] max-w-[6px] rounded-t-[2px] opacity-80 group-hover:opacity-100',
                  item.color,
                )}
                style={{
                  height: `${Math.max(point[item.key] > 0 ? 3 : 0, (point[item.key] / max) * 100)}%`,
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function RankedList({ items, empty }: { items: RankedItem[]; empty: string }) {
  const max = Math.max(1, ...items.map(item => Math.max(item.count, item.tokens)));
  if (items.length === 0) {
    return (
      <div className='flex min-h-[150px] items-center justify-center px-4 text-[11px] text-black-clear-45-v2'>
        {empty}
      </div>
    );
  }
  return (
    <div className='flex flex-col gap-3 px-4 py-3'>
      {items.slice(0, 8).map(item => {
        const value = item.tokens || item.count;
        return (
          <div key={item.key}>
            <div className='mb-1 flex items-center justify-between gap-3 text-[11px] leading-4'>
              <span className='min-w-0 truncate text-black-clear-65-v2'>{item.label}</span>
              <span className='shrink-0 tabular-nums text-black-clear-45-v2'>
                {item.tokens
                  ? `${formatCompact(item.tokens)} tokens`
                  : `${integerNumber.format(item.count)}×`}
              </span>
            </div>
            <div className='h-1 rounded-full bg-black-clear-4-v2'>
              <div
                className='h-1 rounded-full bg-button-solid-brand-v2'
                style={{ width: `${Math.max(4, (value / max) * 100)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ActivityHeatmap({ daily }: { daily: UsageReport['daily'] }) {
  const max = Math.max(1, ...daily.map(point => point.tokens + point.messages * 100));
  return (
    <div className='px-4 py-3'>
      <div className='grid grid-flow-col grid-rows-7 justify-start gap-1'>
        {daily.map(point => {
          const value = point.tokens + point.messages * 100;
          const intensity = value === 0 ? 0 : Math.max(0.18, value / max);
          return (
            <span
              key={point.day}
              className='size-3 rounded-[3px] border border-black-clear-6-v2'
              style={{
                backgroundColor:
                  value === 0
                    ? undefined
                    : `color-mix(in srgb, var(--color-button-solid-brand-v2) ${Math.round(intensity * 100)}%, transparent)`,
              }}
              title={`${formatDay(point.day)} · ${formatCompact(point.tokens)} tokens · ${point.messages} messages`}
            />
          );
        })}
      </div>
      <div className='mt-3 flex items-center gap-1 text-[9px] text-black-clear-45-v2'>
        <span>
          <Trans>Less</Trans>
        </span>
        {[0, 0.2, 0.45, 0.7, 1].map(level => (
          <span
            key={level}
            className='size-2.5 rounded-[2px] border border-black-clear-6-v2'
            style={{
              backgroundColor:
                level === 0
                  ? undefined
                  : `color-mix(in srgb, var(--color-button-solid-brand-v2) ${Math.round(level * 100)}%, transparent)`,
            }}
          />
        ))}
        <span>
          <Trans>More</Trans>
        </span>
      </div>
    </div>
  );
}

function TopChats({ chats }: { chats: UsageReport['topChats'] }) {
  if (chats.length === 0) {
    return (
      <div className='flex min-h-[140px] items-center justify-center text-[11px] text-black-clear-45-v2'>
        <Trans>No chat activity yet</Trans>
      </div>
    );
  }
  return (
    <div className='overflow-x-auto'>
      <table className='w-full min-w-[560px] border-collapse text-left'>
        <thead>
          <tr className='border-b border-black-clear-6-v2 text-[10px] uppercase tracking-[0.04em] text-black-clear-45-v2'>
            <th className='px-4 py-2 font-medium'>
              <Trans>Chat</Trans>
            </th>
            <th className='px-3 py-2 text-right font-medium'>
              <Trans>Tokens</Trans>
            </th>
            <th className='px-3 py-2 text-right font-medium'>
              <Trans>Messages</Trans>
            </th>
            <th className='px-4 py-2 text-right font-medium'>
              <Trans>Tools</Trans>
            </th>
          </tr>
        </thead>
        <tbody>
          {chats.map(chat => (
            <tr key={chat.sessionId} className='border-b border-black-clear-4-v2 last:border-b-0'>
              <td className='max-w-[360px] px-4 py-2.5'>
                <div className='truncate text-[12px] leading-[18px] text-black-clear-85-v2'>
                  {chat.name}
                </div>
                <div className='truncate text-[10px] leading-4 text-black-clear-45-v2'>
                  {chat.projectName}
                </div>
              </td>
              <td className='px-3 py-2.5 text-right text-[11px] tabular-nums text-black-clear-65-v2'>
                {formatCompact(chat.tokens)}
              </td>
              <td className='px-3 py-2.5 text-right text-[11px] tabular-nums text-black-clear-65-v2'>
                {integerNumber.format(chat.messages)}
              </td>
              <td className='px-4 py-2.5 text-right text-[11px] tabular-nums text-black-clear-65-v2'>
                {integerNumber.format(chat.toolCalls)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QuotaPanel({ summary, error }: { summary: QuotaSummary | null; error: string | null }) {
  return (
    <Panel title={t`Enterprise quota`} detail={t`Effective limits for this signed-in account`}>
      {summary?.models.length ? (
        <div className='grid gap-2 p-4 sm:grid-cols-2'>
          {summary.models.slice(0, 6).map(model => {
            const constraint =
              model.constraints.find(item => item.scope === model.limitingScope) ??
              model.constraints[0];
            const ratio = constraint?.limit
              ? Math.min(1, constraint.consumed / constraint.limit)
              : 0;
            return (
              <div
                key={model.routeKey}
                className='min-w-0 border-b border-black-clear-6-v2 pb-2 last:border-b-0 sm:[&:nth-last-child(-n+2)]:border-b-0'
              >
                <div className='flex items-center justify-between gap-3 text-[11px]'>
                  <span className='truncate text-black-clear-65-v2'>{model.displayName}</span>
                  <span className='shrink-0 tabular-nums text-black-clear-45-v2'>
                    {model.decision === 'denied'
                      ? t`Unavailable`
                      : `${formatCredits(model.remainingCredits ?? 0)} credits left`}
                  </span>
                </div>
                <div className='mt-1.5 h-1 rounded-full bg-black-clear-4-v2'>
                  <div
                    className='h-1 rounded-full bg-button-solid-brand-v2'
                    style={{ width: `${ratio * 100}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className='flex min-h-[96px] items-center justify-center px-4 text-center text-[11px] text-black-clear-45-v2'>
          {error ?? t`No published Enterprise quota is available.`}
        </div>
      )}
    </Panel>
  );
}

export const UsageReportView: MainRouteView<'usage-report'> = function UsageReportView() {
  const [rangeDays, setRangeDays] = useState<7 | 30>(30);
  const [chartMode, setChartMode] = useState<ChartMode>('daily');
  const [report, setReport] = useState<UsageReport | null>(null);
  const [quotaSummary, setQuotaSummary] = useState<QuotaSummary | null>(null);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void Promise.allSettled([
      ipcService.enterprise.usageReport(rangeDays),
      ipcService.enterprise.quotaSummary(),
    ]).then(([reportResult, quotaResult]) => {
      if (cancelled) return;
      if (reportResult.status === 'fulfilled') {
        setReport(reportResult.value);
      } else {
        setError(
          reportResult.reason instanceof Error
            ? reportResult.reason.message
            : t`Unable to load usage report`,
        );
      }
      if (quotaResult.status === 'fulfilled') {
        setQuotaSummary(quotaResult.value);
        setQuotaError(null);
      } else {
        setQuotaSummary(null);
        setQuotaError(
          quotaResult.reason instanceof Error
            ? quotaResult.reason.message
            : t`Unable to load quota`,
        );
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [rangeDays, refreshKey]);

  const tokenDaily = useMemo(() => {
    if (!report) return [];
    return report.enterprise.available ? report.enterprise.daily : report.daily;
  }, [report]);
  const chartPoints = useMemo(
    () => buildTokenChartPoints(tokenDaily, chartMode),
    [tokenDaily, chartMode],
  );

  if (!loading && !report) {
    return (
      <div className='flex h-full items-center justify-center p-6'>
        <div className='flex max-w-[360px] flex-col items-center text-center'>
          <AccountIcon className='size-8 text-black-clear-45-v2' />
          <div className='mt-3 text-[13px] font-medium text-black-clear-85-v2'>
            <Trans>Usage report is unavailable</Trans>
          </div>
          <div className='mt-1 text-[11px] leading-5 text-black-clear-45-v2'>{error}</div>
          <div className='mt-2 text-[11px] leading-5 text-black-clear-45-v2'>
            <Trans>Use the account menu in the sidebar to sign in or refresh your account.</Trans>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className='flex h-full min-h-0 flex-col bg-background-manager-background-v2'>
      <div
        data-testid='usage-report-toolbar'
        className='flex h-14 shrink-0 items-center border-b border-black-clear-8-v2 px-4'
      >
        <span className='truncate text-[13px] font-semibold text-black-clear-85-v2'>
          <Trans>Usage report</Trans>
        </span>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto'>
        <div
          data-testid='usage-report-content'
          className='mx-auto flex w-full max-w-[1120px] flex-col gap-4 p-4 pb-8'
        >
          <div
            data-testid='usage-report-controls'
            className='flex min-h-7 w-full items-center justify-end gap-2'
          >
            <SegmentedControl
              value={rangeDays}
              options={[
                { value: 7, label: t`7 days` },
                { value: 30, label: t`30 days` },
              ]}
              onChange={setRangeDays}
            />
            <button
              type='button'
              aria-label={t`Refresh usage report`}
              className='flex size-7 items-center justify-center rounded-[7px] text-black-clear-45-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
              onClick={() => setRefreshKey(value => value + 1)}
            >
              <ArrowRotateCwIcon className={cn('size-4', loading && 'animate-spin')} />
            </button>
          </div>
          {report ? (
            <>
              {report.enterprise.error ? (
                <div className='rounded-[8px] border border-status-warning-warning-transparent-v2 bg-status-warning-warning-transparent-v2 px-3 py-2 text-[11px] leading-5 text-status-warning-warning-v2'>
                  <Trans>Enterprise billing data could not be loaded.</Trans>{' '}
                  {report.enterprise.error} <Trans>Local Deck activity is still shown below.</Trans>
                </div>
              ) : null}

              <div className='grid grid-cols-2 gap-x-3 gap-y-4 rounded-[10px] border border-black-clear-8-v2 bg-black-clear-2-v2 px-4 py-3 sm:grid-cols-3 lg:grid-cols-6'>
                <Metric
                  label={report.enterprise.available ? t`Lifetime tokens` : t`Local tokens`}
                  value={formatCompact(
                    report.enterprise.available
                      ? report.enterprise.totalTokens
                      : report.summary.localTokens,
                  )}
                  detail={report.enterprise.available ? t`Enterprise gateway` : t`This device`}
                />
                <Metric
                  label={t`Messages`}
                  value={formatCompact(report.summary.messages)}
                  detail={t`${report.summary.sessions} active chats`}
                />
                <Metric
                  label={t`Peak day`}
                  value={formatCompact(report.summary.peakDayTokens)}
                  detail={t`local tokens`}
                />
                <Metric
                  label={t`Longest task`}
                  value={formatCompact(report.summary.longestTask?.tokens ?? 0)}
                  detail={report.summary.longestTask?.name ?? t`No task yet`}
                />
                <Metric
                  label={t`Current streak`}
                  value={t`${report.summary.currentStreakDays} days`}
                  detail={t`Longest ${report.summary.longestStreakDays} days`}
                />
                <Metric
                  label={t`Credits charged`}
                  value={formatCredits(report.enterprise.chargedCreditUnits)}
                  detail={t`${report.enterprise.requests} model requests`}
                />
              </div>

              <div className='grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.8fr)]'>
                <Panel
                  title={t`Token trend`}
                  detail={
                    report.enterprise.available
                      ? t`Authoritative Enterprise model usage`
                      : t`Persisted usage on this device`
                  }
                  action={
                    <SegmentedControl
                      value={chartMode}
                      options={[
                        { value: 'daily', label: t`Daily` },
                        { value: 'weekly', label: t`Weekly` },
                        { value: 'cumulative', label: t`Cumulative` },
                      ]}
                      onChange={setChartMode}
                    />
                  }
                >
                  <div className='px-3 pb-1 pt-2'>
                    <TokenChart points={chartPoints} />
                  </div>
                </Panel>
                <Panel
                  title={t`Activity map`}
                  detail={t`Messages and token activity on this device`}
                >
                  <ActivityHeatmap daily={report.daily} />
                </Panel>
              </div>

              <div className='grid gap-4 lg:grid-cols-2'>
                <Panel
                  title={t`Activity by feature`}
                  detail={t`Messages, tools, and Skills used each day`}
                >
                  <FeatureActivity daily={report.daily} />
                </Panel>
                <QuotaPanel summary={quotaSummary} error={quotaError} />
              </div>

              <Panel title={t`Top chats`} detail={t`Ranked by persisted token usage`}>
                <TopChats chats={report.topChats} />
              </Panel>

              <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-4'>
                <Panel title={t`Models`} detail={t`Messages and token usage`}>
                  <RankedList
                    items={report.enterprise.available ? report.enterprise.models : report.models}
                    empty={t`No model usage yet`}
                  />
                </Panel>
                <Panel title={t`Surfaces`} detail={t`Where messages were sent`}>
                  <RankedList items={report.surfaces} empty={t`No surface activity yet`} />
                </Panel>
                <Panel
                  title={t`Tool activity`}
                  detail={t`${report.summary.toolCalls} calls on this device`}
                >
                  <RankedList items={report.tools} empty={t`No tools used in this range`} />
                </Panel>
                <Panel
                  title={t`Skills used`}
                  detail={t`${report.summary.skillCalls} invocations on this device`}
                >
                  <RankedList items={report.skills} empty={t`No Skills used in this range`} />
                </Panel>
              </div>

              <div className='flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[10px] leading-4 text-black-clear-45-v2'>
                <span className='flex items-center gap-1'>
                  <CreditsIcon className='size-3' />
                  <Trans>Credits and gateway tokens come from Verdent Enterprise.</Trans>
                </span>
                <span className='flex items-center gap-1'>
                  <ChatDotsIcon className='size-3' />
                  <Trans>Chats, tools, Skills, and streaks come from this Deck profile.</Trans>
                </span>
                <span className='flex items-center gap-1'>
                  <ModelsIcon className='size-3' />
                  <Trans>Forked history is counted only once.</Trans>
                </span>
              </div>
            </>
          ) : (
            <div className='flex h-64 items-center justify-center text-[11px] text-black-clear-45-v2'>
              <Trans>Loading usage report…</Trans>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
