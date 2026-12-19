import {
  OverlayScrollbarsComponent,
  type OverlayScrollbarsComponentProps,
  type OverlayScrollbarsComponentRef,
} from 'overlayscrollbars-react';
import { forwardRef } from 'react';
import { cn } from '../utils';
import 'overlayscrollbars/overlayscrollbars.css';
import './OverlayScroll.less';

export type OverlayScrollMode = 'normal' | 'thin';
export type OverlayScrollTheme = 'light' | 'dark';

export type OverlayScrollProps = OverlayScrollbarsComponentProps & {
  mode?: OverlayScrollMode;
  theme?: OverlayScrollTheme;
};

export const OverlayScroll = forwardRef<OverlayScrollbarsComponentRef, OverlayScrollProps>(
  (props, ref) => {
    const { defer = true, options, className, mode = 'normal', theme = 'light', ...rest } = props;
    const baseOptions = options === false ? {} : options;
    const mergedOptions: OverlayScrollbarsComponentProps['options'] = {
      ...baseOptions,
      scrollbars: {
        autoHide: 'scroll',
        theme: theme === 'dark' ? 'os-theme-dark' : 'os-theme-light',
        ...baseOptions?.scrollbars,
      },
    };

    return (
      <OverlayScrollbarsComponent
        ref={ref}
        defer={defer}
        className={cn(className, mode === 'thin' && 'os-theme-thin')}
        options={mergedOptions}
        {...rest}
      />
    );
  },
);

OverlayScroll.displayName = 'OverlayScroll';

export type { OverlayScrollbarsComponentRef };
