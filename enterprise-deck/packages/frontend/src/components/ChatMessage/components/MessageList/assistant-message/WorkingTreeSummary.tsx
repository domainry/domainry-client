import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { formatProcessDuration } from './ProcessDurationLabel';
import { ProcessSummaryRow } from './ProcessSummaryRow';

interface WorkingTreeSummaryProps {
  durationMs: number | null;
  isCollapsed: boolean;
  onToggle: () => void;
}

export const WorkingTreeSummary = ({
  durationMs,
  isCollapsed,
  onToggle,
}: WorkingTreeSummaryProps) => {
  useLingui();

  const label =
    durationMs !== null
      ? t`Worked for ${formatProcessDuration(durationMs)}`
      : t`Worked`;

  return (
    <ProcessSummaryRow
      label={label}
      isCollapsed={isCollapsed}
      canToggle
      onToggle={onToggle}
    />
  );
};
