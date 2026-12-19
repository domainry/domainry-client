import {
  ProcessDurationLabel,
  type ProcessDurationSubject,
} from './ProcessDurationLabel';
import { ProcessSummaryRow } from './ProcessSummaryRow';

interface ProcessSummaryProps {
  startTimestamp?: number;
  endTimestamp: number | null;
  status: 'running' | 'success' | 'pending' | 'error' | 'stopped';
  isCollapsed: boolean;
  canToggle: boolean;
  onToggle: () => void;
  subject?: ProcessDurationSubject;
}

export function ProcessSummary({
  startTimestamp,
  endTimestamp,
  status,
  isCollapsed,
  canToggle,
  onToggle,
  subject,
}: ProcessSummaryProps) {
  return (
    <ProcessSummaryRow
      label={
        <ProcessDurationLabel
          startTimestamp={startTimestamp}
          endTimestamp={endTimestamp}
          status={status}
          animateWhileRunning={isCollapsed}
          subject={subject}
        />
      }
      isCollapsed={isCollapsed}
      canToggle={canToggle}
      onToggle={onToggle}
    />
  );
}
