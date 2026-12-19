import type { ChangeEvent, InputHTMLAttributes } from 'react';
import { forwardRef } from 'react';
import { SearchIcon } from '../icons';
import { cn } from '../utils';

type NativeInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'size'>;

export interface SearchInputProps extends NativeInputProps {
  value: string;
  onValueChange: (value: string) => void;
  /** Extra classes for the outer wrapper (use this to set width, etc.). */
  className?: string;
  /** Extra classes for the inner <input>. */
  inputClassName?: string;
  /** Icon size in px. Defaults to 12. */
  iconSize?: number;
}

/**
 * Compact search input used across manager panels and settings sections.
 * Style parity with `h-8` rounded/bordered search boxes in the design system.
 */
export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
  (
    { value, onValueChange, className, inputClassName, iconSize = 12, placeholder, ...rest },
    ref,
  ) => {
    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
      onValueChange(event.target.value);
    };

    return (
      <div
        className={cn(
          'flex h-8 items-center gap-1 rounded border border-border-clear-6-4-v2 bg-background-feed-AI-background-v2 px-2',
          className,
        )}
      >
        <SearchIcon size={iconSize} className='shrink-0 text-black-clear-65-v2' />
        <input
          {...rest}
          ref={ref}
          type='search'
          value={value}
          onChange={handleChange}
          placeholder={placeholder}
          className={cn(
            'min-w-0 flex-1 bg-transparent text-[12px] font-normal leading-[18px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-25-v2',
            inputClassName,
          )}
        />
      </div>
    );
  },
);

SearchInput.displayName = 'SearchInput';
