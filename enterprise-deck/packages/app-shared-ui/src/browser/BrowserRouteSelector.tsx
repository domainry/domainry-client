import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from '@verdent/design';
import { Check } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  EXTENSION_MENU_ITEM_CLASS_NAME,
  EXTENSION_MENU_OVERLAY_CLASS_NAME,
} from '../components/overlayStyles';
import { getOptionalDesignIcon } from './designIconFallback';
import {
  formatPreviewRouteLabel,
  getEffectivePreviewRoutes,
  type PreviewRoute,
  resolvePreviewRouteUrl,
} from './previewRouteUtils';

const JumpIcon = getOptionalDesignIcon('JumpIcon') ?? (() => null);

export interface BrowserRouteSelectorProps {
  routes: PreviewRoute[];
  currentPathname: string;
  onSelect: (path: string) => void;
  previewUrl?: string;
  refreshAction: ReactNode;
}

export function BrowserRouteSelector({
  routes,
  currentPathname,
  onSelect,
  previewUrl,
  refreshAction,
}: BrowserRouteSelectorProps) {
  useLingui();

  const triggerRef = useRef<HTMLDivElement>(null);
  const [triggerWidth, setTriggerWidth] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  // Clicks inside the preview webview/iframe never bubble to this document,
  // so the default outside-click dismiss cannot see them. When the embedded
  // content steals focus the host window fires `blur` — use it to close.
  useEffect(() => {
    if (!isOpen) return;
    const handleWindowBlur = () => setIsOpen(false);
    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, [isOpen]);

  const effectiveRoutes = getEffectivePreviewRoutes(routes, currentPathname);
  const selectedRoute = effectiveRoutes.find(route => route.path === currentPathname);
  const triggerLabel = selectedRoute ? formatPreviewRouteLabel(selectedRoute) : currentPathname;
  const openUrl = resolvePreviewRouteUrl(previewUrl, currentPathname);

  return (
    <div ref={triggerRef} className='w-full min-w-0'>
      <Dropdown
        placement='bottom'
        disableAnimation
        triggerScaleOnOpen={false}
        isOpen={isOpen}
        classNames={{
          content: EXTENSION_MENU_OVERLAY_CLASS_NAME,
        }}
        onOpenChange={open => {
          if (open && triggerRef.current) {
            setTriggerWidth(triggerRef.current.offsetWidth);
          }
          setIsOpen(open);
        }}
      >
      <DropdownTrigger>
        <div
          role='button'
          tabIndex={0}
          className='flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-[8px] bg-background-deck-leftbutton-v2 py-[5px] pl-3 pr-2 text-black-clear-85-v2'
        >
          <span className='min-w-0 flex-1 truncate text-left text-[14px] font-normal leading-[22px]'>
            {triggerLabel}
          </span>
          {openUrl ? (
            <span
              role='button'
              tabIndex={0}
              title={t`Open in new tab`}
              aria-label={t`Open in new tab`}
              className='flex size-4 shrink-0 items-center justify-center text-black-clear-65-v2 transition-colors hover:text-black-clear-85-v2'
              onClick={event => {
                event.stopPropagation();
                window.open(openUrl, '_blank', 'noopener,noreferrer');
              }}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                event.stopPropagation();
                window.open(openUrl, '_blank', 'noopener,noreferrer');
              }}
            >
              <JumpIcon size={16} className='shrink-0' />
            </span>
          ) : (
            <JumpIcon size={16} className='shrink-0 text-black-clear-65-v2' />
          )}
          <div className='h-5 w-px shrink-0 bg-black-clear-10-v2' />
          {refreshAction}
        </div>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={t`Page routes`}
        selectionMode='single'
        selectedKeys={[currentPathname]}
        onSelectionChange={keys => {
          const next = Array.from(keys)[0] as string | undefined;
          if (next) onSelect(next);
        }}
        classNames={{ base: 'max-h-[368px] overflow-y-auto', list: 'gap-[2px]' }}
        style={triggerWidth > 0 ? { width: Math.max(0, triggerWidth - 13) } : undefined}
        itemClasses={{
          base: EXTENSION_MENU_ITEM_CLASS_NAME,
          title: 'text-[14px] font-normal leading-[22px] text-black-clear-85-v2',
          selectedIcon: 'hidden',
        }}
      >
        {effectiveRoutes.map(route => (
          <DropdownItem
            key={route.path}
            textValue={formatPreviewRouteLabel(route)}
            endContent={
              route.path === currentPathname ? (
                <Check size={16} strokeWidth={2} className='text-black-clear-85-v2' />
              ) : null
            }
          >
            {formatPreviewRouteLabel(route)}
          </DropdownItem>
        ))}
      </DropdownMenu>
      </Dropdown>
    </div>
  );
}
