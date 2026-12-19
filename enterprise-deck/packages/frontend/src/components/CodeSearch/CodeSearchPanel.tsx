import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Spinner } from '@verdent/design';
import {
  ArrowUpAIcon,
  ClosureIcon,
  MatchCaseIcon,
  SearchIcon,
} from '@verdent/design/icons';
import { IconButton, Input } from '@verdent/design/v2';
import type { GrepContentMatch, GrepSearchParams, GrepSearchResponse } from '@verdent/shared';
import { useDebounceFn, useMemoizedFn } from 'ahooks';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ipcService } from '@/services/IPCService';
import type { ModelTransport } from '../../models/modelTransport';
import { CodeSearchResultList } from './CodeSearchResultList';

const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface CodeSearchPanelProps {
  projectId: number;
  workspaceId?: string;
  basePath: string;
  transport?: ModelTransport;
  onFileSelect?: (filePath: string, lineNumber?: number) => void;
  onClose?: () => void;
}

export const CodeSearchPanel = observer((props: CodeSearchPanelProps) => {
  useLingui();
  const { projectId, workspaceId, basePath, transport = ipcService, onFileSelect, onClose } = props;

  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [includeGlob, setIncludeGlob] = useState('');
  const [excludeGlob, setExcludeGlob] = useState('');
  const [includeGlobFocused, setIncludeGlobFocused] = useState(false);
  const [excludeGlobFocused, setExcludeGlobFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<GrepSearchResponse | null>(null);
  const [ignoreCase, setIgnoreCase] = useState(true);

  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setSearchQuery('');
    setIncludeGlob('');
    setExcludeGlob('');
    setIgnoreCase(true);
    setResponse(null);
    setError(null);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  }, [projectId, workspaceId, basePath]);

  const performSearch = useMemoizedFn(async (query: string, caseSensitive?: boolean) => {
    if (!query.trim()) {
      setResponse(null);
      setError(null);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    setIsLoading(true);
    setError(null);

    try {
      const params: GrepSearchParams = {
        regex: escapeRegex(query),
        searchPath: basePath,
        outputMode: 'content',
        ignoreCase: caseSensitive !== undefined ? !caseSensitive : ignoreCase,
        limit: 100,
      };

      if (includeGlob.trim()) {
        params.glob = includeGlob.trim();
      }
      if (excludeGlob.trim()) {
        params.excludeGlob = excludeGlob.trim();
      }

      const result = await transport.file.grepSearch(projectId, params, workspaceId);
      if (!abortControllerRef.current?.signal.aborted) {
        setResponse(result);
        if (!result.success && result.error) {
          setError(result.error);
        }
      }
    } catch (err) {
      if (!abortControllerRef.current?.signal.aborted) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        setResponse(null);
      }
    } finally {
      if (!abortControllerRef.current?.signal.aborted) {
        setIsLoading(false);
      }
    }
  });

  const { run: debouncedSearch } = useDebounceFn(
    () => {
      performSearch(searchQuery);
    },
    { wait: 300 },
  );

  const handleQueryChange = useCallback(
    (value: string) => {
      setSearchQuery(value);
      debouncedSearch();
    },
    [debouncedSearch],
  );

  const handleIncludeGlobChange = useCallback(
    (value: string) => {
      setIncludeGlob(value);
      if (searchQuery.trim()) {
        debouncedSearch();
      }
    },
    [debouncedSearch, searchQuery],
  );

  const handleExcludeGlobChange = useCallback(
    (value: string) => {
      setExcludeGlob(value);
      if (searchQuery.trim()) {
        debouncedSearch();
      }
    },
    [debouncedSearch, searchQuery],
  );

  const handleResultClick = useMemoizedFn((match: GrepContentMatch) => {
    onFileSelect?.(match.filePath, match.lineNumber);
  });

  const matches = response?.contentMatches || [];
  const totalMatches = response?.totalMatches || 0;
  const shownMatches = response?.shownMatches || 0;

  return (
    <div className='flex flex-col h-full overflow-hidden w-full'>
      <div className='flex flex-col px-3 py-2 rounded-[4px]'>
        <div className='flex items-center gap-2'>
          <Input
            ref={inputRef}
            size={32}
            value={searchQuery}
            onValueChange={handleQueryChange}
            placeholder={t`Search`}
            classNames={{ base: 'min-w-0 flex-1', inputWrapper: '!pr-1' }}
            endContent={
              <IconButton
                icon={<MatchCaseIcon />}
                size={24}
                isSelected={!ignoreCase}
                tooltip={t`Match case`}
                placement='top'
                onPress={() => {
                  const newIgnoreCase = !ignoreCase;
                  setIgnoreCase(newIgnoreCase);
                  if (searchQuery.trim()) {
                    performSearch(searchQuery, !newIgnoreCase);
                  }
                }}
                className={ignoreCase ? 'text-black-clear-45-v2' : undefined}
              />
            }
          />
          {onClose && (
            <IconButton
              size={28}
              icon={<ClosureIcon />}
              tooltip={t`Close`}
              onPress={onClose}
            />
          )}
        </div>

        <button
          onClick={() => setShowFilters(!showFilters)}
          className='flex items-center justify-between h-6'
        >
          <div className='flex-1 h-px bg-border-clear-10-6-v2' />
          <ArrowUpAIcon
            className={cn(
              'w-3 h-3 mx-2 text-black-clear-45-v2 transition-transform',
              !showFilters && 'rotate-180',
            )}
          />
          <div className='flex-1 h-px bg-border-clear-10-6-v2' />
        </button>

        {showFilters && (
          <div className='flex flex-col gap-2'>
            <Input
              size={32}
              value={includeGlob}
              onValueChange={handleIncludeGlobChange}
              onFocus={() => setIncludeGlobFocused(true)}
              onBlur={() => setIncludeGlobFocused(false)}
              placeholder={includeGlobFocused ? 'e.g. *.ts, src/**/*.tsx' : t`Files to include`}
            />
            <Input
              size={32}
              value={excludeGlob}
              onValueChange={handleExcludeGlobChange}
              onFocus={() => setExcludeGlobFocused(true)}
              onBlur={() => setExcludeGlobFocused(false)}
              placeholder={excludeGlobFocused ? 'e.g. *.ts, src/**/*.tsx' : t`Files to exclude`}
            />
          </div>
        )}
      </div>

      <div className='flex-1 overflow-hidden'>
        {isLoading && (
          <div className='flex items-center justify-center h-full'>
            <Spinner size='md' />
          </div>
        )}

        {!isLoading && error && (
          <div className='flex items-center justify-center h-full p-4'>
            <div className='text-center text-status-danger-content-v2'>
              <p className='text-sm'>{error}</p>
            </div>
          </div>
        )}

        {!isLoading && !error && matches.length === 0 && searchQuery.trim() && (
          <div className='flex flex-col items-center justify-center h-full p-4 gap-2'>
            <SearchIcon size={24} className='text-black-clear-45-v2' />
            <p className='text-sm text-black-clear-45-v2'>{t`No results`}</p>
          </div>
        )}

        {!isLoading && !error && matches.length > 0 && (
          <CodeSearchResultList
            matches={matches}
            basePath={basePath}
            totalMatches={totalMatches}
            shownMatches={shownMatches}
            onResultClick={handleResultClick}
          />
        )}

        {!isLoading && !error && !searchQuery.trim() && (
          <div className='flex items-center justify-center h-full p-4'>
            {/* <p className='text-sm text-black-clear-45-v2'>{t`Enter a search term to find in files`}</p> */}
          </div>
        )}
      </div>
    </div>
  );
});
