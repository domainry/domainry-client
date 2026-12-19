import { CircularProgress } from '@verdent/design';
import { AgentUsageMetadata } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { Tooltip } from '@verdent/design';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';

interface ContextUsageIndicatorProps {
  usage?: AgentUsageMetadata;
  /** When set, overrides usage.context_limit for display purposes. */
  contextLimitOverride?: number;
}

function getContextLimitDisplay(limit: number): string {
  if (typeof limit !== 'number' || isNaN(limit)) return '';
  if (limit >= 1_000_000_000_000) {
    return `${Math.round(limit / 1_000_000_000_000)}T`;
  }
  if (limit >= 1_000_000_000) {
    return `${Math.round(limit / 1_000_000_000)}B`;
  }
  if (limit >= 1_000_000) {
    return `${Math.round(limit / 1_000_000)}M`;
  }
  if (limit >= 1_000) {
    return `${Math.round(limit / 1_000)}K`;
  }
  return limit.toString();
}

export const ContextUsageIndicator = observer(({ usage, contextLimitOverride }: ContextUsageIndicatorProps) => {
  useLingui();
  const contextLimit = contextLimitOverride ?? usage?.context_limit ?? 200_000;
  const contextUsageRatio = usage?.context_usage_ratio;
  // When overriding the limit, recalculate the ratio against the new limit
  const effectiveRatio =
    contextLimitOverride && usage?.context_usage_ratio != null && usage?.context_limit
      ? (usage.context_usage_ratio * usage.context_limit) / contextLimitOverride
      : contextUsageRatio;
  const contextUsed = effectiveRatio != null ? Math.round(effectiveRatio * 100) : undefined;

  if (contextUsed === undefined) {
    return null;
  }

  const displayValue = contextUsed ?? 0;
  const tokenUsed = Math.round((effectiveRatio ?? 0) * contextLimit);
  const tokenUsedText = tokenUsed > 1000 ? `${Math.round(tokenUsed / 1000)}K` : `${tokenUsed}`;
  const tipContent = t`${displayValue}% · ${tokenUsedText} / ${getContextLimitDisplay(contextLimit)} context used`;

  return (
    <Tooltip content={tipContent} placement='bottom'>
      <div className='inline-flex items-center gap-1 select-none'>
        <CircularProgress
          size='sm'
          value={displayValue}
          showValueLabel={false}
          strokeWidth={3}
          aria-label={tipContent}
          classNames={{
            svg: 'w-[13px] h-[13px]',
            indicator: 'text-clear-600',
            track: 'text-clear-400',
          }}
        />
        <span className='text-[13px] text-clear-700 dark:text-gray-400'>{displayValue}%</span>
      </div>
    </Tooltip>
  );
});
