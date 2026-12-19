import { t } from '@lingui/core/macro';
import { ClosureIcon, DownIcon, SearchIcon, UpIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import type { KeyboardEventHandler, ReactNode, Ref } from 'react';

interface SearchPopoverProps {
  value: string;
  placeholder: string;
  resultLabel?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
  terminalSearchBar?: boolean;
  navigation: {
    disabled?: boolean;
    onPrevious: () => void;
    onNext: () => void;
  };
  onChange: (value: string) => void;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
  onClose: () => void;
}

export function SearchPopover({
  value,
  placeholder,
  resultLabel,
  inputRef,
  className = '',
  terminalSearchBar = false,
  navigation,
  onChange,
  onKeyDown,
  onClose,
}: SearchPopoverProps) {
  return (
    <div
      data-terminal-search-bar={terminalSearchBar ? '' : undefined}
      className={`flex h-[64px] w-[300px] flex-col overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px] ${className}`}
    >
      <div className='flex h-[32px] shrink-0 items-center gap-[8px] border-b border-black-clear-4-v2 px-[8px]'>
        <SearchIcon size={14} className='shrink-0 text-black-clear-45-v2' />
        <input
          ref={inputRef}
          value={value}
          onChange={event => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className='h-full min-w-0 flex-1 bg-transparent text-[13px] font-normal leading-[20px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-25-v2'
        />
        <IconButton
          icon={<ClosureIcon />}
          size={20}
          aria-label={t`Close search`}
          className='shrink-0'
          onClick={onClose}
        />
      </div>

      <div className='flex h-[31px] shrink-0 items-center gap-[8px] px-[8px]'>
        <span className='min-w-0 flex-1 truncate text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
          {resultLabel}
        </span>
        <div className='flex shrink-0 items-center gap-[8px]'>
          <IconButton
            icon={<UpIcon className='[&>path]:fill-opacity-100' />}
            size={20}
            aria-label={t`Next result`}
            isDisabled={navigation.disabled}
            onClick={navigation.onNext}
          />
          <IconButton
            icon={<DownIcon className='[&>path]:fill-opacity-100' />}
            size={20}
            aria-label={t`Previous result`}
            isDisabled={navigation.disabled}
            onClick={navigation.onPrevious}
          />
        </div>
      </div>
    </div>
  );
}
