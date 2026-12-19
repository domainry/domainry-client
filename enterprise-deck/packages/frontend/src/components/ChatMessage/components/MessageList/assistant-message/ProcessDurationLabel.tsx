import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { useEffect, useRef, useState } from 'react';

import ShinyText from '@/components/ShinyText';

export type ProcessDurationStatus =
  | 'running'
  | 'success'
  | 'pending'
  | 'error'
  | 'stopped';

export type ProcessDurationSubject = 'work' | 'review' | 'task-updates';

interface ProcessDurationLabelProps {
  startTimestamp?: number;
  endTimestamp: number | null;
  status: ProcessDurationStatus;
  animateWhileRunning?: boolean;
  subject?: ProcessDurationSubject;
}

export function formatProcessDuration(durationMs: number): string {
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) {
    return seconds > 0 ? `${minutes}min ${seconds}s` : `${minutes}min`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}min` : `${hours}h`;
}

function getProcessDurationLabel(
  status: ProcessDurationStatus,
  subject: ProcessDurationSubject,
  duration: string | null,
): string {
  switch (status) {
    case 'running':
      if (subject === 'task-updates') {
        return duration
          ? t`Reviewing task updates for ${duration}`
          : t`Reviewing task updates…`;
      }
      if (duration) {
        return subject === 'review'
          ? t`Reviewing for ${duration}`
          : t`Working for ${duration}`;
      }
      return subject === 'review' ? t`Reviewing` : t`Working`;
    case 'success':
      if (subject === 'task-updates') {
        return duration
          ? t`Reviewed task updates in ${duration}`
          : t`Reviewed task updates`;
      }
      if (duration) {
        return subject === 'review'
          ? t`Reviewed for ${duration}`
          : t`Worked for ${duration}`;
      }
      return subject === 'review' ? t`Reviewed` : t`Worked`;
    case 'pending':
      return duration ? t`Waiting for input ${duration}` : t`Waiting for input`;
    case 'stopped':
      return duration ? t`You stopped after ${duration}` : t`You stopped`;
    case 'error':
      return subject === 'work' ? t`Work failed` : t`Review failed`;
  }
}

export function ProcessDurationLabel({
  startTimestamp,
  endTimestamp,
  status,
  animateWhileRunning = false,
  subject = 'work',
}: ProcessDurationLabelProps) {
  useLingui();
  const [now, setNow] = useState(() => Date.now());
  const displayedDurationMsRef = useRef(0);
  const trackedStartTimestampRef = useRef(startTimestamp);

  if (trackedStartTimestampRef.current !== startTimestamp) {
    trackedStartTimestampRef.current = startTimestamp;
    displayedDurationMsRef.current = 0;
  }

  useEffect(() => {
    if (status !== 'running') return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [status]);

  const measuredDurationMs =
    startTimestamp != null
      ? Math.max(0, (status === 'running' ? now : (endTimestamp ?? now)) - startTimestamp)
      : null;
  if (
    measuredDurationMs != null &&
    measuredDurationMs > displayedDurationMsRef.current
  ) {
    displayedDurationMsRef.current = measuredDurationMs;
  }

  const duration =
    startTimestamp != null
      ? formatProcessDuration(displayedDurationMsRef.current)
      : null;
  const label = getProcessDurationLabel(status, subject, duration);

  return status === 'running' && animateWhileRunning ? (
    <ShinyText brightness={0.5} pixelsPerSecond={140}>
      {label}
    </ShinyText>
  ) : (
    label
  );
}
