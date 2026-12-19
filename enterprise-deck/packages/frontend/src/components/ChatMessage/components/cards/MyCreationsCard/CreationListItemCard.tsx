import { t } from '@lingui/core/macro';
import { Button } from '@verdent/design/v2';
import { type ReactNode, useCallback, useEffect, useState } from 'react';

interface CreationListItemCardProps {
  icon?: ReactNode;
  iconSrc?: string;
  fallbackIconSrc?: string;
  defaultIconSrc?: string;
  title: string;
  titleBadge?: ReactNode;
  subtitle?: string;
  disabled?: boolean;
  bordered?: boolean;
  actionLabel?: string;
  hoverLabel?: string;
  trailingAction?: ReactNode;
  onOpen: () => void;
}

export function CreationListItemCard({
  icon,
  iconSrc,
  fallbackIconSrc,
  defaultIconSrc,
  title,
  titleBadge,
  subtitle,
  disabled = false,
  bordered = true,
  actionLabel,
  hoverLabel,
  trailingAction,
  onOpen,
}: CreationListItemCardProps) {
  const [currentIconSrc, setCurrentIconSrc] = useState(iconSrc);
  const [isHovered, setIsHovered] = useState(false);
  const resolvedActionLabel = actionLabel ?? t`Open`;
  const resolvedHoverLabel = hoverLabel ?? resolvedActionLabel;

  useEffect(() => {
    setCurrentIconSrc(iconSrc);
  }, [iconSrc]);

  const handleIconError = useCallback(() => {
    if (currentIconSrc === iconSrc && fallbackIconSrc && fallbackIconSrc !== currentIconSrc) {
      setCurrentIconSrc(fallbackIconSrc);
      return;
    }
    if (defaultIconSrc && defaultIconSrc !== currentIconSrc) {
      setCurrentIconSrc(defaultIconSrc);
    }
  }, [currentIconSrc, defaultIconSrc, fallbackIconSrc, iconSrc]);

  return (
    <div
      className={`flex w-full items-center gap-2 px-3 py-2 transition-colors hover:bg-black-clear-2-v2 ${
        bordered
          ? 'rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'
          : ''
      }`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <button
        type='button'
        className='flex min-w-0 flex-1 items-center gap-2 text-left'
        onClick={onOpen}
        disabled={disabled}
      >
        <div className='flex size-7 shrink-0 items-center justify-center'>
          {icon ??
            (currentIconSrc ? (
              <img src={currentIconSrc} alt='' className='size-5' onError={handleIconError} />
            ) : null)}
        </div>
        <div className='flex min-w-0 flex-1 flex-col'>
          <div className='flex min-w-0 items-center gap-1 text-[14px] font-medium leading-5 text-black-clear-85-v2'>
            <span className='truncate'>{title}</span>
            {titleBadge}
          </div>
          {subtitle && (
            <div className='truncate text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
              {isHovered ? resolvedHoverLabel : subtitle}
            </div>
          )}
        </div>
      </button>
      <div className='flex h-[30px] shrink-0 items-center gap-2'>
        <Button
          variant='outline'
          size={28}
          className='h-[30px] shrink-0 px-2.5 !font-normal [&_*]:!font-normal'
          onClick={onOpen}
          isDisabled={disabled}
          aria-label={resolvedActionLabel}
          title={resolvedActionLabel}
        >
          <span>{resolvedActionLabel}</span>
        </Button>
        {trailingAction}
      </div>
    </div>
  );
}
