import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { JumpIcon } from '@verdent/design/icons';
import type { KeyboardEventHandler, ReactNode, Ref } from 'react';
import { BrowserRouteSelector } from './BrowserRouteSelector';
import type { BrowserRoute } from './types';

type BrowserAddressBarProps =
  | {
      variant: 'route-switcher';
      routes: BrowserRoute[];
      currentPathname: string;
      previewUrl?: string;
      refreshAction: ReactNode;
      onSelectRoute: (path: string) => void;
    }
  | {
      variant: 'url-input';
      value: string;
      placeholder?: string;
      inputRef?: Ref<HTMLInputElement>;
      navigationActions?: ReactNode;
      onFocus?: () => void;
      onBlur?: () => void;
      onChange: (value: string) => void;
      onKeyDown: KeyboardEventHandler<HTMLInputElement>;
      openExternalAction?: ReactNode;
      refreshAction: ReactNode;
    };

export function BrowserAddressBar(props: BrowserAddressBarProps) {
  useLingui();

  if (props.variant === 'route-switcher') {
    return (
      <BrowserRouteSelector
        routes={props.routes}
        currentPathname={props.currentPathname}
        onSelect={props.onSelectRoute}
        previewUrl={props.previewUrl}
        refreshAction={props.refreshAction}
      />
    );
  }

  return (
    <div className='flex h-8 w-full min-w-0 items-center gap-2 rounded-[8px] bg-background-deck-leftbutton-v2 py-[5px] pl-3 pr-2'>
      {props.navigationActions ? (
        <>
          <div className='flex h-4 shrink-0 items-center gap-2'>{props.navigationActions}</div>
          <div className='h-5 w-px shrink-0 bg-black-clear-10-v2' />
        </>
      ) : null}
      <input
        type='text'
        value={props.value}
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        onChange={event => props.onChange(event.target.value)}
        onKeyDown={props.onKeyDown}
        className='min-w-0 flex-1 bg-transparent text-[14px] font-normal leading-[22px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-35-v2'
        placeholder={props.placeholder ?? t`Enter a URL…`}
        ref={props.inputRef}
      />
      {props.openExternalAction ?? (
        <JumpIcon size={16} className='shrink-0 text-black-clear-65-v2 opacity-0' />
      )}
      <div className='h-5 w-px shrink-0 bg-black-clear-10-v2' />
      {props.refreshAction}
    </div>
  );
}
