import { t } from '@lingui/core/macro';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design';
import { CheckIcon, IncreaseIcon, Website3Icon } from '@verdent/design/icons';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectSourceKind } from '../../../models/projectSource';
import { BrowserFavicon } from './BrowserFavicon';

export interface BrowserPreviewTarget {
  id: number | string;
  projectId: number;
  projectSource: ProjectSourceKind;
  title: string | null;
  favicon?: string | null;
  url: string;
  origin: string;
  urlPath: string;
  routes?: Array<{ path: string; label: string }>;
  port: number | null;
  lastSeenAt: number | null;
  updatedAt: number;
  isPreview: boolean;
}

interface BrowserPreviewTargetMenuProps {
  /** Scope from the owning browser pane; needed when hidden panes remain mounted. */
  testIdPrefix?: string;
  targets: BrowserPreviewTarget[];
  activeUrl?: string;
  isLoading?: boolean;
  onOpenBlankTab: () => void;
  onOpenTarget: (target: BrowserPreviewTarget) => void;
}

function previewTargetTitle(target: BrowserPreviewTarget): string {
  const title = target.title?.trim();
  if (title) return title;

  try {
    const parsed = new URL(target.url);
    return target.port ? `${parsed.hostname}:${target.port}` : parsed.hostname;
  } catch {
    return target.url;
  }
}

function previewTargetKey(target: BrowserPreviewTarget): string {
  return `${target.origin}${target.urlPath}`;
}

function PreviewTargetIcon({ target }: { target: BrowserPreviewTarget }) {
  if (target.favicon) {
    return (
      <BrowserFavicon
        src={target.favicon}
        className='size-4 shrink-0 rounded-[4px] object-cover'
      />
    );
  }

  const initial = previewTargetTitle(target).trim().charAt(0).toUpperCase();
  return (
    <span className='flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-status-success-success-v2 text-[10px] font-normal leading-none text-white'>
      {initial || <Website3Icon size={12} />}
    </span>
  );
}

function PreviewTargetRow({
  testIdPrefix,
  target,
  isActive,
  onClick,
}: {
  testIdPrefix?: string;
  target: BrowserPreviewTarget;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type='button'
      data-testid={
        testIdPrefix
          ? `${testIdPrefix}-target-${target.id}`
          : `browser-preview-target-${target.projectSource}-${target.projectId}-${target.id}`
      }
      data-preview-project-id={target.projectId}
      data-preview-project-source={target.projectSource}
      data-preview-target-id={target.id}
      className={clsx(
        'flex h-[30px] w-full shrink-0 items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-left text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2',
        isActive && 'bg-black-clear-4-v2',
      )}
      title={target.url}
      onClick={onClick}
    >
      <PreviewTargetIcon target={target} />
      <span className='min-w-0 flex-1 truncate text-[12px] font-normal leading-[18px]'>
        {previewTargetTitle(target)}
      </span>
      {isActive ? <CheckIcon size={14} className='shrink-0 text-black-clear-65-v2' /> : null}
    </button>
  );
}

export function BrowserPreviewTargetMenu({
  testIdPrefix,
  targets,
  activeUrl,
  isLoading,
  onOpenBlankTab,
  onOpenTarget,
}: BrowserPreviewTargetMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const visibleTargets = useMemo(() => targets.slice(0, 8), [targets]);
  const activeKey = useMemo(() => {
    if (!activeUrl) return null;
    try {
      const parsed = new URL(activeUrl);
      return `${parsed.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return activeUrl;
    }
  }, [activeUrl]);

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openMenu = () => {
    cancelClose();
    setIsOpen(true);
    console.info(
      `[browser-new-tab] phase=menu.hover targets=${visibleTargets.length} loading=${Boolean(isLoading)}`,
    );
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false);
      closeTimerRef.current = null;
    }, 120);
  };

  useEffect(() => () => cancelClose(), []);

  const trigger: ReactNode = (
    <button
      type='button'
      data-testid={testIdPrefix ? `${testIdPrefix}-new-tab` : 'browser-preview-new-tab'}
      onClick={onOpenBlankTab}
      aria-label={t`New tab`}
      title={t`New tab`}
      className='flex size-8 flex-none items-center justify-center rounded-[8px] text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2'
    >
      <IncreaseIcon size={16} />
    </button>
  );

  return (
    <div
      onMouseEnter={openMenu}
      onMouseLeave={scheduleClose}
      onFocus={openMenu}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) scheduleClose();
      }}
    >
      <Popover
        isOpen={isOpen}
        onOpenChange={nextOpen => {
          setIsOpen(nextOpen);
          console.info(
            `[browser-new-tab] phase=menu.state open=${nextOpen} targets=${visibleTargets.length}`,
          );
        }}
        triggerScaleOnOpen={false}
        placement='bottom-start'
        offset={4}
      >
        <PopoverTrigger>{trigger}</PopoverTrigger>
        <PopoverContent
          onMouseEnter={openMenu}
          onMouseLeave={scheduleClose}
          className='popover-dropdown !flex !w-[314px] !min-w-[314px] !max-w-[314px] !flex-col !items-start !overflow-hidden'
        >
          <div className='flex w-full max-h-[254px] flex-col items-stretch gap-[2px] overflow-y-auto'>
            {visibleTargets.map(target => (
              <PreviewTargetRow
                key={`${target.projectSource}:${target.projectId}:${target.id}`}
                testIdPrefix={testIdPrefix}
                target={target}
                isActive={activeKey === previewTargetKey(target)}
                onClick={() => {
                  void onOpenTarget(target);
                  setIsOpen(false);
                }}
              />
            ))}
            {isLoading && visibleTargets.length === 0 ? (
              <div className='flex h-[30px] items-center px-[6px] text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                {t`Loading…`}
              </div>
            ) : null}
          </div>
          <div className='mx-[-6px] h-0 w-[314px] shrink-0 border-t border-black-clear-6-v2' />
          <button
            type='button'
            data-testid={
              testIdPrefix ? `${testIdPrefix}-open-website` : 'browser-preview-open-website'
            }
            className='flex h-[30px] w-full shrink-0 items-center justify-center gap-1 rounded-[8px] px-[6px] py-[3px] text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2'
            onClick={() => {
              onOpenBlankTab();
              setIsOpen(false);
            }}
          >
            <Website3Icon size={16} className='text-black-clear-65-v2' />
            <span className='text-[12px] font-normal leading-[18px]'>{t`Open website`}</span>
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );
}
