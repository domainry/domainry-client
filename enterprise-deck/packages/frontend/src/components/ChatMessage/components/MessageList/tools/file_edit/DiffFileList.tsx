import { cn } from '@verdent/design/v2';
import {
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type UIEvent,
  useEffect,
  useState,
} from 'react';

export const DIFF_FILE_LIST_CLASS_NAME = 'overflow-y-auto px-2 py-2';
export const DIFF_FILE_LIST_MAX_HEIGHT_CLASS_NAME = 'max-h-[180px]';
export const DIFF_FILE_LIST_FADE_HEIGHT_CLASS_NAME = 'max-h-[170px]';
export const DIFF_FILE_LIST_FADE_STYLE = {
  WebkitMaskImage:
    'linear-gradient(to bottom, black 0, black calc(100% - 28px), transparent 100%)',
  maskImage:
    'linear-gradient(to bottom, black 0, black calc(100% - 28px), transparent 100%)',
} satisfies CSSProperties;
export const DIFF_FILE_LINE_CLASS_NAME =
  'flex-auto [&_.file-path]:!text-[13px] [&_.file-name]:!text-[13px]';
export const DIFF_FILE_ACTION_BUTTON_CLASS_NAME = 'shrink-0 text-black-clear-85-v2';
export const DIFF_FILE_ACTION_ICON_SIZE = 12;
export const DIFF_FILE_ACTION_BUTTON_SIZE = 'sm' as const;

export function shouldFadeDiffFileList(itemCount: number): boolean {
  return itemCount > 5;
}

export function isDiffFileListAtBottom(
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
): boolean {
  return scrollTop + clientHeight >= scrollHeight - 1;
}

interface DiffFileListProps extends HTMLAttributes<HTMLDivElement> {
  itemCount: number;
  contentKey?: string;
}

export function DiffFileList({
  itemCount,
  contentKey,
  className,
  style,
  onScroll,
  ...props
}: DiffFileListProps) {
  const [isAtBottom, setIsAtBottom] = useState(false);
  const shouldFade = shouldFadeDiffFileList(itemCount);

  useEffect(() => {
    setIsAtBottom(false);
  }, [contentKey, itemCount]);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
    setIsAtBottom(isDiffFileListAtBottom(scrollTop, clientHeight, scrollHeight));
    onScroll?.(event);
  };

  return (
    <div
      className={cn(
        DIFF_FILE_LIST_CLASS_NAME,
        shouldFade
          ? DIFF_FILE_LIST_FADE_HEIGHT_CLASS_NAME
          : DIFF_FILE_LIST_MAX_HEIGHT_CLASS_NAME,
        className,
      )}
      style={{
        ...style,
        ...(shouldFade && !isAtBottom ? DIFF_FILE_LIST_FADE_STYLE : undefined),
      }}
      onScroll={handleScroll}
      {...props}
    />
  );
}

interface DiffFileListRowProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onClick' | 'onKeyDown'> {
  onActivate: () => void;
}

export function DiffFileListRow({
  className,
  onActivate,
  ...props
}: DiffFileListRowProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onActivate();
  };

  return (
    <div
      role='button'
      tabIndex={0}
      className={cn(
        'flex h-[28px] cursor-pointer items-center gap-1 rounded-[8px] px-2 py-1 transition-colors duration-150 hover:bg-black-clear-4-v2 focus-visible:bg-black-clear-4-v2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-clear-10-6-v2',
        className,
      )}
      onClick={onActivate}
      onKeyDown={handleKeyDown}
      {...props}
    />
  );
}
