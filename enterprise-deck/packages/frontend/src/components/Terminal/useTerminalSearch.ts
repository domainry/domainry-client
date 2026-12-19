import { SearchAddon, ISearchOptions, ISearchDecorationOptions } from '@xterm/addon-search';
import { Terminal } from '@xterm/xterm';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../ThemeContext';

interface SearchState {
  resultIndex: number;
  resultCount: number;
}

interface TerminalSearchResult {
  searchAddon: SearchAddon | null;
  isSearchVisible: boolean;
  searchState: SearchState;
  showSearch: () => void;
  hideSearch: () => void;
  findNext: (term: string, options?: ISearchOptions) => boolean;
  findPrevious: (term: string, options?: ISearchOptions) => boolean;
  clearSearch: () => void;
}

const LIGHT_DECORATIONS: ISearchDecorationOptions = {
  matchBackground: '#FFEB99',
  matchBorder: '#D4B800',
  matchOverviewRuler: '#D4B800',
  activeMatchBackground: '#FFD700',
  activeMatchBorder: '#FF8C00',
  activeMatchColorOverviewRuler: '#FF8C00',
};

const DARK_DECORATIONS: ISearchDecorationOptions = {
  matchBackground: '#5C4D00',
  matchBorder: '#8B7500',
  matchOverviewRuler: '#8B7500',
  activeMatchBackground: '#7A6500',
  activeMatchBorder: '#FFA500',
  activeMatchColorOverviewRuler: '#FFA500',
};

function useTerminalSearch(terminal: Terminal | null): TerminalSearchResult {
  const searchAddonRef = useRef<SearchAddon | null>(null);
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchState, setSearchState] = useState<SearchState>({
    resultIndex: -1,
    resultCount: 0,
  });
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const searchOptions: ISearchOptions = useMemo(
    () => ({
      decorations: isDark ? DARK_DECORATIONS : LIGHT_DECORATIONS,
    }),
    [isDark],
  );

  useEffect(() => {
    if (!terminal) return;

    const searchAddon = new SearchAddon();
    terminal.loadAddon(searchAddon);
    searchAddonRef.current = searchAddon;

    const disposable = searchAddon.onDidChangeResults(({ resultIndex, resultCount }) => {
      setSearchState({ resultIndex, resultCount });
    });

    return () => {
      disposable.dispose();
      searchAddon.dispose();
      searchAddonRef.current = null;
    };
  }, [terminal]);

  const showSearch = useCallback(() => {
    setIsSearchVisible(true);
  }, []);

  const hideSearch = useCallback(() => {
    setIsSearchVisible(false);
    searchAddonRef.current?.clearDecorations();
    setSearchState({ resultIndex: -1, resultCount: 0 });
  }, []);

  const findNext = useCallback(
    (term: string, options?: ISearchOptions) => {
      if (!searchAddonRef.current || !term) return false;
      return searchAddonRef.current.findNext(term, { ...searchOptions, ...options });
    },
    [searchOptions],
  );

  const findPrevious = useCallback(
    (term: string, options?: ISearchOptions) => {
      if (!searchAddonRef.current || !term) return false;
      return searchAddonRef.current.findPrevious(term, { ...searchOptions, ...options });
    },
    [searchOptions],
  );

  const clearSearch = useCallback(() => {
    searchAddonRef.current?.clearDecorations();
    setSearchState({ resultIndex: -1, resultCount: 0 });
  }, []);

  return {
    searchAddon: searchAddonRef.current,
    isSearchVisible,
    searchState,
    showSearch,
    hideSearch,
    findNext,
    findPrevious,
    clearSearch,
  };
}

export { useTerminalSearch };
export type { TerminalSearchResult, SearchState };
