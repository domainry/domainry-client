import { Terminal } from '@xterm/xterm';
import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { TerminalModel } from '../../models/TerminalModel';
import { useAddToChatOptional } from '../AddToChat/useAddToChat';
import { TerminalSearchBar, TerminalSearchBarHandle } from './TerminalSearchBar';
import { TerminalView, TerminalViewHandle } from './TerminalView';
import { useTerminalSearch } from './useTerminalSearch';

interface TerminalContainerProps {
  terminal: TerminalModel;
  className?: string;
}

interface TerminalContainerHandle {
  triggerResize: () => void;
  showSearch: () => void;
  hideSearch: () => void;
}

const TerminalContainer = observer(
  forwardRef<TerminalContainerHandle, TerminalContainerProps>((props, ref) => {
    const { terminal, className } = props;
    const viewRef = useRef<TerminalViewHandle>(null);
    const searchBarRef = useRef<TerminalSearchBarHandle>(null);
    const [xterm, setXterm] = useState<Terminal | null>(null);
    const addToChatService = useAddToChatOptional();
    const search = useTerminalSearch(xterm);

    const handleShowSearch = useCallback(() => {
      if (search.isSearchVisible) {
        searchBarRef.current?.focus();
      } else {
        search.showSearch();
      }
    }, [search]);

    const handleCloseSearch = useCallback(() => {
      search.hideSearch();
      xterm?.focus();
    }, [search, xterm]);

    useImperativeHandle(ref, () => ({
      triggerResize: () => {
        viewRef.current?.triggerResize();
      },
      showSearch: handleShowSearch,
      hideSearch: handleCloseSearch,
    }));

    const handleXtermReady = (term: Terminal) => {
      setXterm(term);
    };

    const handleAddToChat = useCallback(
      (payload: { selectedText: string; startLine?: number; endLine?: number }) => {
        const { selectedText, startLine, endLine } = payload;
        if (!addToChatService) return;
        addToChatService.sendCodeToChat({
          filePath: `terminal://${terminal.id}`,
          title: 'Terminal',
          isDirectory: false,
          startLine,
          endLine,
          code: selectedText,
        });
      },
      [addToChatService, terminal.id],
    );

    return (
      <div className='relative w-full h-full flex flex-col'>
        {search.isSearchVisible && (
          <div className='absolute right-3 top-0 z-10'>
            <TerminalSearchBar
              ref={searchBarRef}
              searchState={search.searchState}
              onFindNext={search.findNext}
              onFindPrevious={search.findPrevious}
              onClose={handleCloseSearch}
              onClear={search.clearSearch}
            />
          </div>
        )}
        <div className='flex-1 min-h-0'>
          <TerminalView
            ref={viewRef}
            terminal={terminal}
            className={className}
            onXtermReady={handleXtermReady}
            onSearchClose={search.isSearchVisible ? handleCloseSearch : undefined}
            onAddToChat={handleAddToChat}
            isSearchActive={search.isSearchVisible}
          />
        </div>
      </div>
    );
  }),
);

export { TerminalContainer };
export type { TerminalContainerHandle };
