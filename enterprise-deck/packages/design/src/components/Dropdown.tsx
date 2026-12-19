import {
  Dropdown as HeroDropdown,
  DropdownTrigger as HeroDropdownTrigger,
  DropdownMenu as HeroDropdownMenu,
  DropdownItem as HeroDropdownItem,
  DropdownSection as HeroDropdownSection,
  type DropdownProps as HeroDropdownProps,
  type DropdownMenuProps as HeroDropdownMenuProps,
  type DropdownItemProps as HeroDropdownItemProps,
  type DropdownSectionProps as HeroDropdownSectionProps,
} from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';

export type DropdownProps = HeroDropdownProps;

export const Dropdown = ({ children, classNames, ...props }: DropdownProps) => {
  const mergedClassNames = {
    ...classNames,
    content: cn(
      'verd-dropdown',
      '!bg-background-deck-overlay-modal-v2',
      '!border !border-black-clear-6-v2',
      '!rounded-[6px]',
      '!shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)]',
      '!backdrop-blur-[15px]',
      '!p-[6px]',
      'min-h-[62px] max-h-[380px] min-w-[52px]',
      classNames?.content,
    ),
  } as HeroDropdownProps['classNames'];

  return (
    <HeroDropdown
      shadow='none'
      radius='none'
      triggerScaleOnOpen={false}
      classNames={mergedClassNames}
      {...props}
    >
      {children}
    </HeroDropdown>
  );
};

export const DropdownTrigger = HeroDropdownTrigger;

export interface DropdownMenuProps<T extends object = object>
  extends Omit<HeroDropdownMenuProps<T>, 'classNames'> {
  classNames?: HeroDropdownMenuProps<T>['classNames'];
  itemClasses?: HeroDropdownMenuProps<T>['itemClasses'];
}

export const DropdownMenu = forwardRef<HTMLUListElement, DropdownMenuProps>(
  ({ classNames, className, itemClasses, ...props }, ref) => {
    const mergedItemClasses = {
      base: cn(
        'min-w-[40px] !px-[6px] !py-[3px] !rounded-[4px]',
        'data-[hover=true]:!bg-black-clear-6-v2 data-[focus=true]:!bg-black-clear-6-v2 data-[selectable=true]:focus:!bg-black-clear-6-v2',
        itemClasses?.base,
      ),
      wrapper: cn('items-start justify-center min-w-0 gap-[4px]', itemClasses?.wrapper),
      title: cn('text-black-clear-85-v2 text-xs font-normal leading-[18px]', itemClasses?.title),
      description: cn(
        'text-black-clear-45-v2 text-[10px] leading-[16px]',
        itemClasses?.description,
      ),
      selectedIcon: itemClasses?.selectedIcon,
      shortcut: itemClasses?.shortcut,
    } as NonNullable<HeroDropdownMenuProps['itemClasses']>;

    return (
      <HeroDropdownMenu
        ref={ref}
        className={cn('p-0', className)}
        classNames={{
          ...classNames,
          base: cn('gap-[6px]', classNames?.base),
          list: cn('gap-[2px] p-0', classNames?.list),
        }}
        itemClasses={mergedItemClasses}
        {...props}
      />
    );
  },
) as <T extends object>(
  props: DropdownMenuProps<T> & { ref?: React.Ref<HTMLUListElement> },
) => React.ReactElement;

(DropdownMenu as React.FC).displayName = 'DropdownMenu';

export type DropdownItemProps = HeroDropdownItemProps;

export const DropdownItem = HeroDropdownItem;

export interface DropdownSectionProps<T extends object = object>
  extends Omit<HeroDropdownSectionProps<T>, 'classNames'> {
  classNames?: HeroDropdownSectionProps<T>['classNames'];
}

const DropdownSectionBase = <T extends object = object>({
  classNames,
  ...props
}: DropdownSectionProps<T>) => {
  return (
    <HeroDropdownSection
      classNames={{
        ...classNames,
        base: cn('!mb-0', classNames?.base),
        heading: cn(
          'text-black-clear-45-v2 text-xs font-medium px-[6px] py-[4px]',
          classNames?.heading,
        ),
        group: cn('gap-[2px]', classNames?.group),
        divider: cn('bg-black-clear-6-v2 h-px !my-[6px] !mx-0 !mt-[6px]', classNames?.divider),
      }}
      {...props}
    />
  );
};

export const DropdownSection = Object.assign(DropdownSectionBase, {
  displayName: 'DropdownSection',
  getCollectionNode: (HeroDropdownSection as any).getCollectionNode,
});
