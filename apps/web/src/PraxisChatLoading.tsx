import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react';
import { useZCodeIntl } from '@/i18n/IntlProvider.js';
import { formatRunningWorkDuration } from '@/lib/workDuration.js';
import './chat-loading.css';

type LoadingProps = ComponentPropsWithoutRef<'div'> & {
  loading: boolean;
  initialElapsedMs?: number;
  size?: 'sm' | 'default';
};

function ActivityMark() {
  return (
    <svg data-chat-loading-icon className="praxis-orbit" aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="currentColor">
      <circle cx="10" cy="3.5" r="2.7" />
      <circle cx="15.63" cy="13.25" r="2.7" opacity=".72" />
      <circle cx="4.37" cy="13.25" r="2.7" opacity=".45" />
    </svg>
  );
}

export function ChatLoading({ loading, initialElapsedMs = 0, className, size, ...props }: LoadingProps) {
  const { intl, locale } = useZCodeIntl();
  const started = useRef(performance.now() - initialElapsedMs);
  const [elapsed, setElapsed] = useState(initialElapsedMs);
  useEffect(() => {
    started.current = Math.min(started.current, performance.now() - initialElapsedMs);
  }, [initialElapsedMs, loading]);
  useEffect(() => {
    if (!loading) {
      started.current = Infinity;
      return;
    }
    const timer = window.setInterval(() => setElapsed(performance.now() - started.current), 1000);
    return () => window.clearInterval(timer);
  }, [loading]);
  if (!loading) return null;
  return (
    <div role="status" {...props} className={['praxis-working', className].filter(Boolean).join(' ')} data-size={size}>
      <ActivityMark />
      <span>{intl.formatMessage({ id: 'chat.loading.working' })}</span>
      <span aria-hidden="true" className="text-ui-caption text-foreground-subtle tabular-nums">
        {formatRunningWorkDuration(elapsed, descriptor => intl.formatMessage(descriptor), locale)}
      </span>
    </div>
  );
}
