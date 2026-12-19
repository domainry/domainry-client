import { useEffect } from 'react';
import { LogEntry } from '../services/LogEntry';
import { telemetryService } from '../services/TelemetryService';

type DeckDurationFrom = 'home' | 'manager';
type DeckDurationPage = 'chat' | 'manager';

interface UseDeckDurationTelemetryOptions {
  enabled: boolean;
  from: DeckDurationFrom;
  page: DeckDurationPage;
}

export function useDeckDurationTelemetry({ enabled, from, page }: UseDeckDurationTelemetryOptions) {
  useEffect(() => {
    if (!enabled) return;

    let startTime: number | null = null;

    const start = () => {
      if (startTime !== null) return;
      startTime = Date.now();
    };

    const stop = () => {
      if (startTime === null) return;

      const currentStartTime = startTime;
      const endTime = Date.now();
      startTime = null;

      const durationMs = endTime - currentStartTime;
      if (durationMs <= 0) return;

      // duration uses microseconds; start_time/end_time use millisecond timestamps.
      const durationMicroseconds = durationMs * 1000;

      try {
        telemetryService.log(LogEntry.appDuration, {
          from,
          page,
          type: 'duration',
          duration: durationMicroseconds,
          ext: {
            start_time: currentStartTime,
            end_time: endTime,
          },
        });
      } catch (error) {
        console.warn('Deck duration telemetry error:', error);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        start();
      } else {
        stop();
      }
    };

    const startIfVisible = () => {
      if (document.visibilityState === 'visible') {
        start();
      }
    };

    if (document.visibilityState === 'visible') {
      start();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', startIfVisible);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('pageshow', startIfVisible);
    };
  }, [enabled, from, page]);
}
