import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { SearchPopover } from '../SearchPopover';
import type { SearchState } from './useTerminalSearch';

interface TerminalSearchBarProps {
  searchState: SearchState;
  onFindNext: (term: string) => boolean;
  onFindPrevious: (term: string) => boolean;
  onClose: () => void;
  onClear: () => void;
}

interface TerminalSearchBarHandle {
  focus: () => void;
}

const TerminalSearchBar = forwardRef<TerminalSearchBarHandle, TerminalSearchBarProps>(
  (props, ref) => {
    useLingui();
    const { searchState, onFindNext, onFindPrevious, onClose, onClear } = props;
    const [searchTerm, setSearchTerm] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    useImperativeHandle(ref, () => ({
      focus: () => inputRef.current?.focus(),
    }));

    useEffect(() => {
      inputRef.current?.focus();
    }, []);

    const handleInputChange = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setSearchTerm(value);
        if (value) {
          onFindNext(value);
        } else {
          onClear();
        }
      },
      [onFindNext, onClear],
    );

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (e.shiftKey) {
            onFindPrevious(searchTerm);
          } else {
            onFindNext(searchTerm);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      },
      [searchTerm, onFindNext, onFindPrevious, onClose],
    );

    const handleFindNext = useCallback(() => {
      if (searchTerm) onFindNext(searchTerm);
    }, [searchTerm, onFindNext]);

    const handleFindPrevious = useCallback(() => {
      if (searchTerm) onFindPrevious(searchTerm);
    }, [searchTerm, onFindPrevious]);

    const renderResultCount = () => {
      if (!searchTerm || searchState.resultCount === 0) {
        return searchTerm ? t`No results` : null;
      }
      if (searchState.resultIndex < 0) {
        return `${searchState.resultCount}+`;
      }
      return `${searchState.resultIndex + 1}/${searchState.resultCount}`;
    };

    return (
      <SearchPopover
        inputRef={inputRef}
        value={searchTerm}
        placeholder={t`Search…`}
        resultLabel={renderResultCount()}
        terminalSearchBar
        navigation={{
          disabled: !searchTerm,
          onPrevious: handleFindPrevious,
          onNext: handleFindNext,
        }}
        onChange={value =>
          handleInputChange({
            target: { value },
          } as React.ChangeEvent<HTMLInputElement>)
        }
        onKeyDown={handleKeyDown}
        onClose={onClose}
      />
    );
  },
);

export { TerminalSearchBar };
export type { TerminalSearchBarHandle };
