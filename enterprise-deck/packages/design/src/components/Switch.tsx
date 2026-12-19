import { Switch as HeroSwitch, type SwitchProps as HeroSwitchProps } from '@heroui/react';
import { forwardRef } from 'react';
import { cn } from '../utils';

type SwitchSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface SwitchProps extends Omit<HeroSwitchProps, 'size'> {
  size?: SwitchSize;
}

const sizeClasses: Record<
  SwitchSize,
  { wrapper: string; thumb: string; thumbSelected: string; thumbPressed: string }
> = {
  xl: {
    wrapper: 'w-12 h-7 px-[4.5px] border-0',
    thumb: 'w-[19px] h-[19px]',
    thumbSelected: 'group-data-[selected=true]:ms-[20px]',
    thumbPressed: 'group-data-[pressed=true]:w-[19px] group-data-[selected]:group-data-[pressed]:ml-[20px]',
  },
  lg: {
    wrapper: 'w-10 h-6 px-1 border-0',
    thumb: 'w-4 h-4',
    thumbSelected: 'group-data-[selected=true]:ms-[16px]',
    thumbPressed: 'group-data-[pressed=true]:w-4 group-data-[selected]:group-data-[pressed]:ml-[16px]',
  },
  md: {
    wrapper: 'w-8 h-5 px-[3.5px] border-0',
    thumb: 'w-[13px] h-[13px]',
    thumbSelected: 'group-data-[selected=true]:ms-3',
    thumbPressed: 'group-data-[pressed=true]:w-[13px] group-data-[selected]:group-data-[pressed]:ml-3',
  },
  sm: {
    wrapper: 'w-[26px] h-4 px-[3px] border-0',
    thumb: 'w-[10px] h-[10px]',
    thumbSelected: 'group-data-[selected=true]:ms-[10px]',
    thumbPressed: 'group-data-[pressed=true]:w-[10px] group-data-[selected]:group-data-[pressed]:ml-[10px]',
  },
  xs: {
    wrapper: 'w-[21px] h-3 px-[2px] border-0',
    thumb: 'w-2 h-2',
    thumbSelected: 'group-data-[selected=true]:ms-[8px]',
    thumbPressed: 'group-data-[pressed=true]:w-2 group-data-[selected]:group-data-[pressed]:ml-[8px]',
  },
};

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(
  ({ size = 'md', className, classNames, ...rest }, ref) => {
    const sizeClass = sizeClasses[size];

    return (
      <HeroSwitch
        ref={ref}
        className={className}
        classNames={{
          ...classNames,
          wrapper: cn(
            'isolate',
            'group-data-[selected=true]:bg-button-solid-brand-v2',
            'bg-black-clear-25-v2',
            'group-data-[disabled=true]:opacity-45',
            'border-[0.5px] border-black-clear-4-v2',
            sizeClass.wrapper,
            classNames?.wrapper,
          ),
          thumb: cn(
            'bg-white shadow-sm rounded-full',
            sizeClass.thumb,
            sizeClass.thumbSelected,
            // Disable HeroUI's default press deformation: keep thumb width fixed and
            // hold the selected offset on press so it doesn't snap back on mousedown.
            sizeClass.thumbPressed,
            classNames?.thumb,
          ),
        }}
        {...rest}
      />
    );
  },
);

Switch.displayName = 'Switch';

export type { SwitchProps, SwitchSize };
