import { t } from '@lingui/core/macro';
import type {
  FeedMessageSearchResult,
  FeedSearchScope,
} from '@verdent/core/repositories/ConversationMessageRepository';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import type { ModelTransport } from '../../models/modelTransport';
import type { SessionModel } from '../../models/SessionModel';
import { ipcService } from '../../services/IPCService';
import type { TelemetryPage } from '../ChatMessage/context/ChatMessageContext';
import {
  type FeedSearchTelemetryPage,
  logFeedSearchClick,
  logFeedSearchDisplay,
  mapTelemetryPageToFeedSearchPage,
} from './logSearchTelemetry';

export interface FeedSearchOccurrence {
  result: FeedMessageSearchResult;
  occurrenceIndex: number;
}

export interface FeedSearchOccurrenceContext {
  result: FeedMessageSearchResult;
  query: string;
  occurrenceIndex: number;
}

type FeedSearchLocateResult = void | { status: 'completed' | 'failed' };
export type FeedSearchLocateStatus = 'idle' | 'locating' | 'completed' | 'failed';

export interface UseFeedConversationSearchOptions {
  session: SessionModel | null | undefined;
  scope: FeedSearchScope | null | undefined;
  transport?: Pick<ModelTransport, 'sessions'>;
  telemetryPage?: TelemetryPage | FeedSearchTelemetryPage;
  locateOccurrence?: (
    context: FeedSearchOccurrenceContext,
  ) => FeedSearchLocateResult | Promise<FeedSearchLocateResult>;
}

interface HighlightedOccurrenceSnapshot {
  key: string;
  occurrence: FeedSearchOccurrenceContext;
}

export function useFeedConversationSearch({
  session,
  scope,
  transport = ipcService,
  telemetryPage,
  locateOccurrence,
}: UseFeedConversationSearchOptions) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FeedMessageSearchResult[]>([]);
  const [resultsQuery, setResultsQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const locateGenerationRef = useRef(0);
  const locateOccurrenceRef = useRef(locateOccurrence);
  const selectedOccurrenceRef = useRef<FeedSearchOccurrenceContext | null>(null);
  const [locateRefreshKey, setLocateRefreshKey] = useState(0);
  const [locateStatus, setLocateStatus] = useState<FeedSearchLocateStatus>('idle');
  const [highlightedSnapshot, setHighlightedSnapshot] =
    useState<HighlightedOccurrenceSnapshot | null>(null);
  const searchTelemetryPage = useMemo<FeedSearchTelemetryPage>(
    () => mapTelemetryPageToFeedSearchPage(telemetryPage),
    [telemetryPage],
  );
  locateOccurrenceRef.current = locateOccurrence;

  useEffect(() => {
    return appController.shortcut.listenCommand('workbench.feed.search', () => {
      if (!session || !scope) return;
      setOpen(true);
      logFeedSearchDisplay(searchTelemetryPage);
    });
  }, [scope, searchTelemetryPage, session]);

  useEffect(() => {
    setOpen(false);
    setQuery('');
    setResults([]);
    setResultsQuery('');
    setSelectedIndex(0);
  }, [session?.id]);

  useEffect(() => {
    if (!open || !scope) return undefined;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setResultsQuery('');
      setSelectedIndex(0);
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      transport.sessions
        .searchFeedMessages({ scope, query: trimmed, limit: 200 })
        .then(next => {
          if (cancelled) return;
          setResults(next);
          setResultsQuery(trimmed);
          setSelectedIndex(0);
        })
        .catch(error => {
          if (cancelled) return;
          console.error('[FeedConversationSearch] search failed:', error);
          setResults([]);
          setResultsQuery('');
          setSelectedIndex(0);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, scope, transport]);

  const trimmedQuery = query.trim();
  const occurrences = useMemo(() => buildOccurrences(results), [results]);
  const activeOccurrence =
    resultsQuery === trimmedQuery ? (occurrences[selectedIndex] ?? null) : null;
  const activeOccurrenceContext = useMemo(
    () =>
      activeOccurrence && trimmedQuery
        ? {
            result: activeOccurrence.result,
            query: trimmedQuery,
            occurrenceIndex: activeOccurrence.occurrenceIndex,
          }
        : null,
    [activeOccurrence, trimmedQuery],
  );
  selectedOccurrenceRef.current = activeOccurrenceContext;
  const selectedOccurrenceKey = getFeedSearchOccurrenceKey(activeOccurrenceContext, session?.id);
  const highlightedOccurrence =
    highlightedSnapshot?.key === selectedOccurrenceKey
      ? toFeedSearchOccurrence(highlightedSnapshot.occurrence)
      : null;

  useEffect(() => {
    const selectedOccurrence = selectedOccurrenceRef.current;
    if (!selectedOccurrence || !selectedOccurrenceKey || !locateOccurrenceRef.current) {
      locateGenerationRef.current += 1;
      setLocateStatus('idle');
      setHighlightedSnapshot(null);
      return;
    }

    const generation = ++locateGenerationRef.current;
    setLocateStatus('locating');
    setHighlightedSnapshot(snapshot =>
      snapshot?.key === selectedOccurrenceKey ? snapshot : null,
    );

    void Promise.resolve(locateOccurrenceRef.current(selectedOccurrence))
      .then(result => {
        if (generation !== locateGenerationRef.current) return;
        if (result?.status === 'failed') {
          setLocateStatus('failed');
          setHighlightedSnapshot(null);
          return;
        }
        const latestSelected = selectedOccurrenceRef.current;
        if (
          getFeedSearchOccurrenceKey(latestSelected, session?.id) !== selectedOccurrenceKey ||
          !latestSelected
        ) {
          return;
        }
        setLocateStatus('completed');
        setHighlightedSnapshot({ key: selectedOccurrenceKey, occurrence: latestSelected });
        setLocateRefreshKey(key => key + 1);
      })
      .catch(error => {
        if (generation !== locateGenerationRef.current) return;
        setLocateStatus('failed');
        setHighlightedSnapshot(null);
        console.error('[FeedConversationSearch] locate failed:', error);
      });
  }, [selectedOccurrenceKey]);

  const resultLabel = useMemo(() => {
    if (!trimmedQuery) return '';
    if (resultsQuery !== trimmedQuery) return '';
    if (occurrences.length === 0) return t`No results`;
    return `${selectedIndex + 1}/${occurrences.length} ${t`results`}`;
  }, [occurrences.length, resultsQuery, selectedIndex, trimmedQuery]);

  const moveSelection = (delta: number, target?: 'up_button' | 'down_button') => {
    if (occurrences.length === 0) return;
    if (target) {
      logFeedSearchClick(searchTelemetryPage, target);
    }
    const next = (selectedIndex + delta + occurrences.length) % occurrences.length;
    setSelectedIndex(next);
  };

  const close = () => {
    setOpen(false);
    setQuery('');
    setResults([]);
    setResultsQuery('');
    setSelectedIndex(0);
  };

  const handleQueryChange = (nextQuery: string) => {
    if (!query.trim() && nextQuery.trim()) {
      logFeedSearchClick(searchTelemetryPage, 'search');
    }
    setQuery(nextQuery);
  };

  return {
    open,
    query,
    resultLabel,
    occurrences,
    activeOccurrence,
    activeOccurrenceContext,
    highlightedOccurrence,
    locateRefreshKey,
    locateStatus,
    moveSelection,
    close,
    setQuery: handleQueryChange,
  };
}

function getFeedSearchOccurrenceKey(
  occurrence: FeedSearchOccurrenceContext | null,
  sessionId: string | undefined,
): string | null {
  if (!occurrence) return null;
  return [
    sessionId ?? '',
    occurrence.result.msgId,
    occurrence.result.role,
    occurrence.query,
    occurrence.occurrenceIndex,
  ].join(':');
}

function toFeedSearchOccurrence(occurrence: FeedSearchOccurrenceContext): FeedSearchOccurrence {
  return {
    result: occurrence.result,
    occurrenceIndex: occurrence.occurrenceIndex,
  };
}

function buildOccurrences(results: FeedMessageSearchResult[]): FeedSearchOccurrence[] {
  return results.flatMap(result => {
    const count = Math.max(result.matchRanges.length, 1);
    return Array.from({ length: count }, (_, occurrenceIndex) => ({
      result,
      occurrenceIndex,
    }));
  });
}
