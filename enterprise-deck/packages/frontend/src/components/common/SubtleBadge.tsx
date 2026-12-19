import { cn } from '@verdent/design/v2';
import type { ComponentPropsWithoutRef } from 'react';

export const SUBTLE_BADGE_CLASS_NAME =
  'shrink-0 rounded-[4px] bg-black-clear-4-v2 px-[6px] text-[11px] leading-[16px] text-black-clear-65-v2';

export function SubtleBadge({
  className,
  ...props
}: ComponentPropsWithoutRef<'span'>) {
  return <span className={cn(SUBTLE_BADGE_CLASS_NAME, className)} {...props} />;
}
