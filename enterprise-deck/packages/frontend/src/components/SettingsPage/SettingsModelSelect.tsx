import { cn, Select, type SelectProps } from '@verdent/design/v2';
import {
  settingsSelectClassNames,
  settingsSelectListboxProps,
} from './SettingsComponents';

interface SettingsModelSelectProps extends Omit<SelectProps, 'ref' | 'size'> {
  multiline?: boolean;
  fixedTopContent?: boolean;
}

/** Shared v2 select contract for rich model pickers in settings. */
export const SettingsModelSelect = ({
  className,
  classNames,
  listboxProps,
  popoverProps,
  multiline = false,
  fixedTopContent = false,
  ...props
}: SettingsModelSelectProps) => {
  return (
    <Select
      {...props}
      size={32}
      isMultiline={multiline}
      className={cn('w-full', className)}
      classNames={{
        ...settingsSelectClassNames,
        ...classNames,
        trigger: cn(
          'w-full',
          settingsSelectClassNames.trigger,
          multiline && '!h-auto !min-h-8 !pl-1.5 !pr-2 py-1.5',
          classNames?.trigger,
        ),
        popoverContent: cn(
          settingsSelectClassNames.popoverContent,
          '!max-w-[calc(100vw-24px)]',
          classNames?.popoverContent,
        ),
        listboxWrapper: cn(
          fixedTopContent && '!overflow-hidden',
          classNames?.listboxWrapper,
        ),
      }}
      listboxProps={{
        ...settingsSelectListboxProps,
        ...listboxProps,
        className: cn(
          fixedTopContent &&
            '!flex !min-h-0 !max-h-[256px] !gap-0 !overflow-hidden !p-0',
          listboxProps?.className,
        ),
        classNames: {
          ...settingsSelectListboxProps.classNames,
          ...listboxProps?.classNames,
          list: cn(
            settingsSelectListboxProps.classNames.list,
            fixedTopContent &&
              '!min-h-0 !max-h-[220px] !overflow-y-auto !overscroll-contain !p-1',
            listboxProps?.classNames?.list,
          ),
        },
        itemClasses: {
          ...settingsSelectListboxProps.itemClasses,
          ...listboxProps?.itemClasses,
          base: cn(
            settingsSelectListboxProps.itemClasses.base,
            listboxProps?.itemClasses?.base,
          ),
          title: cn(
            settingsSelectListboxProps.itemClasses.title,
            listboxProps?.itemClasses?.title,
          ),
        },
      }}
      popoverProps={{
        placement: 'bottom-start',
        ...popoverProps,
        className: popoverProps?.className,
        style: { zIndex: 100002, ...popoverProps?.style },
      }}
    />
  );
};
