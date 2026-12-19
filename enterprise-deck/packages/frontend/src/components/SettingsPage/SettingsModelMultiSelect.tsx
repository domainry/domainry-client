import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  ArrowDownAIcon,
  NotSelectedIcon,
  SearchIcon,
  SelectedOkIcon,
} from '@verdent/design/icons';
import { Button, Input, Popover, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { MenuItem, MenuPopoverContent } from '../common/PopoverMenu';

const MENU_POPOVER_HORIZONTAL_PADDING = 12;

export interface SettingsModelMultiSelectOption {
  key: string;
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  disabledTooltip?: string;
  section?: {
    key: string;
    label: ReactNode;
  };
  labelEndContent?: ReactNode;
  onHoverChange?: (hovered: boolean) => void;
}

interface SettingsModelMultiSelectProps {
  options: SettingsModelMultiSelectOption[];
  selectedKeys: string[];
  renderSelectedItem: (key: string) => ReactNode;
  onToggle: (key: string) => void;
  onToggleAll?: (nextSelected: boolean, options: SettingsModelMultiSelectOption[]) => void;
  onSearchChange?: (query: string) => void;
  onOpenChange?: (open: boolean) => void;
  topContent?: ReactNode;
  status?: {
    isDisabled?: boolean;
    isLoading?: boolean;
  };
  identity: {
    ariaLabel: string;
    testIdPrefix: string;
  };
  testIds?: {
    search?: string;
    selectAll?: string;
    option?: (key: string) => string;
  };
}

/** Shared searchable multi-model picker used by settings surfaces. */
export const SettingsModelMultiSelect = ({
  options,
  selectedKeys,
  renderSelectedItem,
  onToggle,
  onToggleAll,
  onSearchChange,
  onOpenChange,
  topContent,
  status,
  identity,
  testIds,
}: SettingsModelMultiSelectProps) => {
  useLingui();
  const { isDisabled, isLoading } = status ?? {};
  const { ariaLabel, testIdPrefix } = identity;
  const [isOpen, setIsOpen] = useState(false);
  const [menuWidth, setMenuWidth] = useState<number>();
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return options;
    return options.filter(
      option =>
        option.label.toLowerCase().includes(normalizedQuery) ||
        option.key.toLowerCase().includes(normalizedQuery),
    );
  }, [options, query]);
  const selectableOptions = useMemo(
    () => filteredOptions.filter(option => !option.disabled),
    [filteredOptions],
  );
  const isAllSelected = useMemo(
    () =>
      selectableOptions.length > 0 &&
      selectableOptions.every(option => selectedSet.has(option.key)),
    [selectableOptions, selectedSet],
  );

  useEffect(() => {
    onSearchChange?.(query);
  }, [onSearchChange, query]);

  const canOpen = !isDisabled && options.length > 0;
  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen && !canOpen) return;
      if (nextOpen) setMenuWidth(triggerRef.current?.getBoundingClientRect().width);
      setIsOpen(nextOpen);
      onOpenChange?.(nextOpen);
      if (!nextOpen) {
        setQuery('');
      }
    },
    [canOpen, onOpenChange],
  );

  return (
    <div className='w-full' data-testid={`${testIdPrefix}model-selector`}>
      <Popover
        placement='bottom-start'
        offset={4}
        updatePositionDeps={[selectedKeys.join('\u0000')]}
        triggerScaleOnOpen={false}
        isOpen={canOpen && isOpen}
        onOpenChange={handleOpenChange}
      >
        <PopoverTrigger>
          <Button
            ref={triggerRef}
            variant='outline'
            size={32}
            isDisabled={!canOpen}
            aria-label={ariaLabel}
            data-testid={`${testIdPrefix}model-selector-trigger`}
            className='h-auto min-h-8 w-full min-w-0 items-start justify-between overflow-hidden px-2 py-1 font-normal'
          >
            <span className='flex min-w-0 flex-1 flex-wrap items-center gap-1'>
              {selectedKeys.length > 0 ? (
                selectedKeys.map(renderSelectedItem)
              ) : (
                <span className='px-0.5 text-sm leading-[22px] text-black-clear-25-v2'>
                  {t`Select an option`}
                </span>
              )}
            </span>
            <span className='ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded'>
              <ArrowDownAIcon
                className={`h-3 w-3 text-black-clear-85-v2 transition-transform ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </Button>
        </PopoverTrigger>

        <MenuPopoverContent
          contentClassName='!min-w-0 !max-w-[calc(100vw-24px)] !overflow-visible !shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)]'
          className='min-w-0 gap-2'
          style={
            typeof menuWidth === 'number' && menuWidth > 0
              ? { minWidth: menuWidth - MENU_POPOVER_HORIZONTAL_PADDING }
              : undefined
          }
        >
          <Input
            value={query}
            onValueChange={setQuery}
            placeholder={t`Enter`}
            classNames={{ innerWrapper: '!gap-0.5' }}
            startContent={
              <SearchIcon size={14} className='shrink-0 text-black-clear-45-v2' />
            }
            data-testid={testIds?.search ?? `${testIdPrefix}model-search`}
          />
          <div className='flex items-center justify-between gap-3 px-[6px] py-[2px]'>
            <span className='text-[11px] leading-4 text-black-clear-45-v2'>
              <Trans>Select model:</Trans>
            </span>
            {onToggleAll && (
              <Button
                variant='ghost'
                size={20}
                isDisabled={selectableOptions.length === 0}
                className='h-5 min-w-0 gap-1 p-0'
                onPress={() => onToggleAll(!isAllSelected, selectableOptions)}
                data-testid={testIds?.selectAll ?? `${testIdPrefix}select-all`}
              >
                <span className='text-[11px] leading-4 text-black-clear-45-v2'>
                  <Trans>Select all</Trans>
                </span>
                {isAllSelected ? (
                  <SelectedOkIcon size={14} className='shrink-0 text-base-text-green-v2' />
                ) : (
                  <NotSelectedIcon size={14} className='shrink-0 text-black-clear-35-v2' />
                )}
              </Button>
            )}
          </div>
          {topContent}
          <div className='flex max-h-[200px] w-[calc(100%+6px)] flex-col gap-[2px] overflow-x-hidden overflow-y-auto pr-[12px] [scrollbar-gutter:stable] [&>*]:shrink-0'>
            {isLoading ? (
              <p className='px-[6px] py-2 text-center text-[13px] leading-5 text-black-clear-35-v2'>
                <Trans>Loading models…</Trans>
              </p>
            ) : filteredOptions.length === 0 ? (
              <p className='px-[6px] py-2 text-center text-[13px] leading-5 text-black-clear-35-v2'>
                <Trans>No results</Trans>
              </p>
            ) : (
              filteredOptions.map((option, index) => {
                const isSelected = selectedSet.has(option.key);
                const previousSectionKey = filteredOptions[index - 1]?.section?.key;
                const shouldRenderSection =
                  option.section && option.section.key !== previousSectionKey;
                const optionItem = (
                  <MenuItem
                    icon={option.icon}
                    label={
                      option.labelEndContent ? (
                        <span className='inline-flex items-center gap-2'>
                          <span>{option.label}</span>
                          {option.labelEndContent}
                        </span>
                      ) : (
                        option.label
                      )
                    }
                    isSelected={isSelected}
                    className='pr-[12px]'
                    disabled={option.disabled}
                    onClick={() => onToggle(option.key)}
                    testId={
                      testIds?.option?.(option.key) ?? `${testIdPrefix}option-${option.key}`
                    }
                    endContent={
                      isSelected ? (
                        <SelectedOkIcon
                          size={14}
                          className='shrink-0 text-base-text-green-v2'
                        />
                      ) : (
                        <NotSelectedIcon
                          size={14}
                          className='shrink-0 text-black-clear-35-v2'
                        />
                      )
                    }
                  />
                );
                return (
                  <Fragment key={option.key}>
                    {shouldRenderSection && (
                      <div className='mt-1 border-t-[0.5px] border-black-clear-6-v2 px-[6px] pb-[6px] pt-2 text-[11px] leading-4 text-black-clear-45-v2'>
                        {option.section?.label}
                      </div>
                    )}
                    <div
                      className={`relative w-[calc(100%+6px)] ${
                        option.disabled ? 'rounded-[8px] hover:bg-black-clear-4-v2' : ''
                      }`}
                      onMouseEnter={() => option.onHoverChange?.(true)}
                      onMouseLeave={() => option.onHoverChange?.(false)}
                    >
                      {optionItem}
                      {option.disabled && option.disabledTooltip && (
                        <Tooltip
                          content={
                            <span className='whitespace-pre-line'>
                              {option.disabledTooltip}
                            </span>
                          }
                          delay={0}
                          placement='top'
                          offset={4}
                          shouldFlip={false}
                          triggerClassName='absolute inset-0 z-10 block'
                          style={{ zIndex: 100003 }}
                        >
                          <button
                            type='button'
                            tabIndex={-1}
                            aria-label={option.disabledTooltip}
                            className='h-full w-full cursor-not-allowed'
                            onClick={event => {
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                          />
                        </Tooltip>
                      )}
                    </div>
                  </Fragment>
                );
              })
            )}
          </div>
        </MenuPopoverContent>
      </Popover>
    </div>
  );
};
