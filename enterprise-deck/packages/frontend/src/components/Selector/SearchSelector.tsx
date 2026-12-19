import { useLingui } from '@lingui/react';
import { SearchIcon } from '@verdent/design/icons';
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { BaseSelectorItem, Selector, SelectorProps, SelectorRef } from './Selector';
import { t } from '@lingui/core/macro';

export interface SearchSelectorProps<Item extends BaseSelectorItem>
  extends Omit<SelectorProps<Item>, 'isLoading' | 'classNames'> {
  classNames?: {
    searchWrapper?: string;
    inputWrapper?: string;
    input?: string;
    searchIcon?: string;
  } & SelectorProps<Item>['classNames'];
  query: string;
  onQuery: (query: string) => void;
  isSearching?: boolean;
  searchPlaceholder?: string;
  inputEndContent?: React.ReactNode;
  itemWrapperClassName?: string;
}

export const SearchSelector = <Item extends BaseSelectorItem>(props: SearchSelectorProps<Item>) => {
  useLingui();
  const {
    renderHeader: originalRenderHeader,
    items,
    query,
    onQuery,
    isSearching = false,
    searchPlaceholder,
    classNames,
    inputEndContent,
    itemWrapperClassName,
    ...rest
  } = props;
  const defaultSearchPlaceholder = t`Search`;
  const [isComposing, setIsComposing] = useState(false);
  const selectorRef = useRef<SelectorRef>(null);
  const { searchWrapper, inputWrapper, input, searchIcon, ...restClassNames } = classNames ?? {};

  const handleInput = (event: React.FormEvent<HTMLInputElement>) => {
    onQuery(event.currentTarget.value);
  };

  useEffect(() => {
    selectorRef.current?.setIndex(0);
  }, [query]);

  const renderHeader = () => {
    return (
      <>
        <div className={clsx('px-[8px] pb-[8px]', !searchWrapper && 'pt-[8px]', searchWrapper)}>
          <div
            className={clsx(
              'bg-black-clear-4-v2 border border-black-clear-6-v2 rounded-[4px] p-[6px] flex items-center gap-2',
              inputWrapper,
            )}
          >
            <SearchIcon className={clsx('w-3.5 h-3.5 text-black-clear-45-v2', searchIcon)} />
            <input
              value={query}
              autoFocus
              className={clsx(
                'bare-input text-black-clear-85-v2 text-[12px] leading-[18px] placeholder:text-[12px] placeholder:text-black-clear-25-v2 flex-1',
                input,
              )}
              onInput={handleInput}
              onKeyDown={event => {
                if (!isComposing) {
                  selectorRef.current?.onKeyDown({ event });
                }
              }}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              placeholder={searchPlaceholder ?? defaultSearchPlaceholder}
            />
            {inputEndContent}
          </div>
        </div>
        {originalRenderHeader?.()}
      </>
    );
  };
  return (
    <Selector
      {...rest}
      classNames={restClassNames}
      isLoading={isSearching}
      ref={selectorRef}
      renderHeader={renderHeader}
      items={items}
      itemWrapperClassName={itemWrapperClassName}
    />
  );
};
