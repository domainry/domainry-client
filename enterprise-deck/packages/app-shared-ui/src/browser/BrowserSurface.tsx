import { cn } from '@verdent/design';
import type { ReactNode } from 'react';
import type { BrowserViewportSpec } from './types';

interface BrowserSurfaceProps {
  className?: string;
  toolbar?: ReactNode;
  tabBar?: ReactNode;
  viewportSpec: BrowserViewportSpec;
  contentClassName?: string;
  framedBackgroundClassName?: string;
  loadingOverlay?: ReactNode;
  children: ReactNode;
}

export function BrowserSurface({
  className,
  toolbar,
  tabBar,
  viewportSpec,
  contentClassName,
  framedBackgroundClassName = 'bg-background-manager-background-v2',
  loadingOverlay,
  children,
}: BrowserSurfaceProps) {
  const isFluid = viewportSpec.width === null;

  return (
    <div
      className={cn(
        'flex h-full w-full min-h-0 min-w-0 flex-col overflow-hidden',
        className ?? 'bg-background-manager-background-v2',
      )}
    >
      {tabBar}
      {toolbar}
      <div
        className={cn(
          'min-h-0 min-w-0 flex-1 w-full',
          isFluid ? 'overflow-hidden' : ['overflow-auto', contentClassName ?? 'bg-background-manager-background-v2'],
        )}
      >
        <div
          className={cn(
            isFluid
              ? 'relative size-full min-h-0 min-w-0'
              : 'flex min-h-full min-w-full items-start justify-center p-4',
          )}
        >
          <div
            className={cn(
              'relative overflow-hidden',
              isFluid ? 'size-full min-h-0 min-w-0' : ['flex-none shadow-md rounded-sm', framedBackgroundClassName],
            )}
            style={
              isFluid
                ? undefined
                : { width: viewportSpec.width ?? undefined, height: viewportSpec.height ?? undefined }
            }
          >
            {children}
            {loadingOverlay}
          </div>
        </div>
      </div>
    </div>
  );
}

interface BrowserContentFrameProps {
  viewportSpec: BrowserViewportSpec;
  contentClassName?: string;
  framedBackgroundClassName?: string;
  loadingOverlay?: ReactNode;
  children: ReactNode;
}

export function BrowserContentFrame({
  viewportSpec,
  contentClassName,
  framedBackgroundClassName = 'bg-background-manager-background-v2',
  loadingOverlay,
  children,
}: BrowserContentFrameProps) {
  const isFluid = viewportSpec.width === null;

  return (
    <div
      className={cn(
        'min-h-0 min-w-0 flex-1 w-full',
        isFluid ? 'overflow-hidden' : ['overflow-auto', contentClassName ?? 'bg-background-manager-background-v2'],
      )}
    >
      <div
        className={cn(
          isFluid
            ? 'relative size-full min-h-0 min-w-0'
            : 'flex min-h-full min-w-full items-start justify-center p-4',
        )}
      >
        <div
          className={cn(
            'relative overflow-hidden',
            isFluid ? 'size-full min-h-0 min-w-0' : ['flex-none shadow-md rounded-sm', framedBackgroundClassName],
          )}
          style={
            isFluid
              ? undefined
              : { width: viewportSpec.width ?? undefined, height: viewportSpec.height ?? undefined }
          }
        >
          {children}
          {loadingOverlay}
        </div>
      </div>
    </div>
  );
}
