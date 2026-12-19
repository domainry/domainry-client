import {
  Select as HeroSelect,
  SelectItem as HeroSelectItem,
  type SelectItemProps as HeroSelectItemProps,
  type SelectProps as HeroSelectProps,
} from '@heroui/react';
import { type ForwardedRef, forwardRef, useCallback, useLayoutEffect, useRef } from 'react';
import { cn } from '../utils';
import type { InputSize } from './Input';
import './Select.less';

type SelectSize = InputSize;

type SelectProps = Omit<
  HeroSelectProps,
  'variant' | 'radius' | 'size' | 'labelPlacement' | 'color'
> & {
  /** Places a test id on HeroUI's interactive select trigger, not its wrapper. */
  triggerTestId?: string;
  size?: SelectSize;
};
type SelectItemProps = HeroSelectItemProps;
export type SelectWithTestIdProps = HeroSelectProps & {
  /** Places a test id on HeroUI's interactive select trigger, not its wrapper. */
  triggerTestId?: string;
};

const sizeClasses: Record<SelectSize, string> = {
  20: 'h-5 min-h-5 rounded-[6px]',
  24: 'h-6 min-h-6 rounded-[6px]',
  28: 'h-7 min-h-7 rounded-[8px]',
  32: 'h-8 min-h-8 rounded-[8px]',
  36: 'h-9 min-h-9 rounded-[8px]',
  40: 'h-10 min-h-10 rounded-[8px]',
};

const valueSizeClasses: Record<SelectSize, string> = {
  20: 'text-xs leading-[18px]',
  24: 'text-xs leading-[18px]',
  28: 'text-sm leading-[22px]',
  32: 'text-sm leading-[22px]',
  36: 'text-sm leading-[22px]',
  40: 'text-sm leading-[22px]',
};

const selectorIconSizeClasses: Record<SelectSize, string> = {
  20: 'size-[14px]',
  24: 'size-[14px]',
  28: 'size-[18px]',
  32: 'size-[18px]',
  36: 'size-[18px]',
  40: 'size-[18px]',
};

const baseClassNames = {
  base: 'data-[disabled=true]:!opacity-[0.45]',
  label:
    'text-[13px] leading-5 !text-black-clear-85-v2 group-data-[invalid=true]:!text-black-clear-85-v2 pb-0',
  mainWrapper: 'h-auto',
  trigger: [
    'px-2 py-0 shadow-none',
    'bg-background-feed-AI-background-v2',
    'border border-border-clear-6-4-v2',
    '!border-[1px] !border-solid', // Force border width and style
    'data-[hover=true]:border-border-clear-6-4-v2',
    'data-[focus=true]:!border-black-clear-15-v2',
    'data-[open=true]:!border-black-clear-15-v2',
    'data-[disabled=true]:!bg-background-feed-AI-background-v2',
    'data-[disabled=true]:!border-border-clear-6-4-v2',
    'data-[disabled=true]:!opacity-100', // Prevent HeroUI's default opacity-disabled (0.5) from stacking with base opacity
    'group-data-[invalid=true]:!border-status-error-error-hover-v2',
    'hover:bg-background-feed-AI-background-v2',
    'data-[hover=true]:bg-background-feed-AI-background-v2',
    'data-[focus=true]:bg-background-feed-AI-background-v2',
  ].join(' '),
  innerWrapper: 'gap-1',
  selectorIcon: 'text-black-clear-85-v2',
  value: 'text-black-clear-85-v2 group-data-[invalid=true]:!text-black-clear-85-v2',
  listboxWrapper: '',
  listbox: 'p-0 gap-0.5',
  popoverContent: [
    'p-1.5 rounded',
    'bg-background-deck-overlay-modal-v2',
    'border border-black-clear-6-v2',
    'shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)]',
    'backdrop-blur-[15px]',
  ].join(' '),
  helperWrapper: 'pt-0',
  description: 'text-[11px] leading-4 text-black-clear-85-v2',
  errorMessage: 'text-[11px] leading-4 text-status-error-error-v2',
};

const selectItemClassNames = {
  base: [
    'verdent-select-item h-6 min-h-6 px-1.5 py-0.5 rounded gap-1',
    'data-[hover=true]:!bg-black-clear-4-v2',
    'data-[selectable=true]:focus:!bg-black-clear-4-v2',
    'data-[selected=true]:!bg-black-clear-4-v2',
  ].join(' '),
  title: 'text-xs leading-[18px] text-black-clear-85-v2',
  selectedIcon: 'text-black-clear-85-v2',
};

function useSelectTriggerRef(
  ref: ForwardedRef<HTMLSelectElement>,
  triggerTestId?: string,
) {
  const selectRef = useRef<HTMLSelectElement | null>(null);
  const setSelectRef = useCallback(
    (node: HTMLSelectElement | null) => {
      selectRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  useLayoutEffect(() => {
    if (!triggerTestId) return;

    const trigger = selectRef.current
      ?.closest<HTMLElement>('[data-slot="base"]')
      ?.querySelector<HTMLElement>('[data-slot="trigger"]');
    if (!trigger) return;

    trigger.setAttribute('data-testid', triggerTestId);
    return () => trigger.removeAttribute('data-testid');
  }, [triggerTestId]);

  return setSelectRef;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      size = 32,
      classNames,
      listboxProps,
      popoverProps,
      isDisabled,
      triggerTestId,
      ...rest
    },
    ref,
  ) => {
    const setSelectRef = useSelectTriggerRef(ref, triggerTestId);
    return (
      <HeroSelect
        ref={setSelectRef}
        isDisabled={isDisabled}
        variant='bordered'
        radius='sm'
        size='sm'
        labelPlacement='outside'
        classNames={{
          ...classNames,
          base: cn(baseClassNames.base, isDisabled && '!opacity-[0.45]', classNames?.base),
          label: cn(baseClassNames.label, classNames?.label),
          mainWrapper: cn(baseClassNames.mainWrapper, classNames?.mainWrapper),
          trigger: cn(baseClassNames.trigger, sizeClasses[size], classNames?.trigger),
          innerWrapper: cn(baseClassNames.innerWrapper, classNames?.innerWrapper),
          selectorIcon: cn(
            baseClassNames.selectorIcon,
            selectorIconSizeClasses[size],
            classNames?.selectorIcon,
          ),
          value: cn(baseClassNames.value, valueSizeClasses[size], classNames?.value),
          listboxWrapper: cn(baseClassNames.listboxWrapper, classNames?.listboxWrapper),
          listbox: cn(baseClassNames.listbox, classNames?.listbox),
          popoverContent: cn(baseClassNames.popoverContent, classNames?.popoverContent),
          helperWrapper: cn(baseClassNames.helperWrapper, classNames?.helperWrapper),
          description: cn(baseClassNames.description, classNames?.description),
          errorMessage: cn(baseClassNames.errorMessage, classNames?.errorMessage),
        }}
        listboxProps={{
          ...listboxProps,
          itemClasses: {
            base: cn(selectItemClassNames.base, listboxProps?.itemClasses?.base),
            title: cn(selectItemClassNames.title, listboxProps?.itemClasses?.title),
            selectedIcon: cn(
              selectItemClassNames.selectedIcon,
              listboxProps?.itemClasses?.selectedIcon,
            ),
          },
        }}
        popoverProps={{
          ...popoverProps,
          style: { zIndex: 100002, ...popoverProps?.style },
        }}
        {...rest}
      />
    );
  },
);

Select.displayName = 'Select';

/**
 * Opt-in raw HeroUI Select with a stable trigger-level test id. Keeping this
 * separate preserves the public Select component's existing visual contract.
 */
export const SelectWithTestId = forwardRef<HTMLSelectElement, SelectWithTestIdProps>(
  ({ triggerTestId, ...rest }, ref) => {
    const setSelectRef = useSelectTriggerRef(ref, triggerTestId);
    return <HeroSelect ref={setSelectRef} {...rest} />;
  },
);

SelectWithTestId.displayName = 'SelectWithTestId';

export const SelectItem = HeroSelectItem;

export type { SelectItemProps, SelectProps, SelectSize };
