import React, { useCallback } from 'react';
import { useSlotChildren, type ComponentRenderProps } from '../../react';

import type { CardProps } from '../catalog';

import { taskFlowStore } from '../../../models/TaskFlowStore';
import { StatusDot, TruncateWithTooltip, safeChildren, useFontColorStyle } from './shared';

export function Card({ element, spec, children }: ComponentRenderProps<CardProps>) {
  const {
    title,
    status,
    subtitle,
    icon,
    closable,
    taskId,
    footer,
    headerExtra,
    gap = 'md',
    padding = 'md',
    style: customStyle,
    className: customClassName,
  } = element.props ?? { title: '' };
  const fontColorStyle = useFontColorStyle();
  const gapClassName =
    gap === 'none' ? 'gap-0' : gap === 'sm' ? 'gap-1' : gap === 'lg' ? 'gap-5' : 'gap-[4px]';
  const paddingClassName =
    padding === 'none'
      ? 'p-0'
      : padding === 'sm'
        ? 'px-[8px] py-[6px]'
        : padding === 'lg'
          ? 'px-[16px] py-[12px]'
          : 'px-[12px] py-[8px]';

  const hasLeadingIndicator = !!icon || !!status;
  const hasTitleSection = !!title || hasLeadingIndicator;
  const headerExtraContent = useSlotChildren(headerExtra, spec);
  const hasHeaderExtra = !!title && headerExtraContent != null;
  const childContent = children != null ? safeChildren(children) : null;
  const footerSlotContent = useSlotChildren(footer, spec);
  const footerContent = typeof footer === 'string' || footer == null ? footer : footerSlotContent;
  const footerClassName =
    typeof footer === 'string'
      ? 'pt-[8px] border-t border-[var(--color-black-clear-4-v2)] text-[12px] text-[var(--color-black-clear-45-v2)]'
      : 'pt-[8px] border-t border-[var(--color-black-clear-4-v2)] flex justify-end';

  const handleClose = useCallback(() => {
    if (taskId) {
      taskFlowStore.removeItem(taskId);
    }
  }, [taskId]);

  return (
    <div
      className={`relative flex flex-col overflow-x-auto overflow-y-hidden max-w-[800px] ${gapClassName} rounded-[6px] transition-all duration-200 border-[0.5px] border-border-clear-10-6-v2 bg-background-manger-modal-v2 hover:border-black-clear-15-v2 ${paddingClassName} ${customClassName ?? ''}`}
      style={{
        ...fontColorStyle,
        ...(customStyle as React.CSSProperties | undefined),
      }}
    >
      {closable && taskId && (
        <button
          type='button'
          onClick={e => {
            e.stopPropagation();
            handleClose();
          }}
          className='absolute right-[8px] top-[8px] flex items-center justify-center w-[20px] h-[20px] rounded-full text-[var(--color-black-clear-45-v2)] hover:text-[var(--color-black-clear-65-v2)] hover:bg-[var(--color-black-clear-6-v2)] transition-colors cursor-pointer'
          aria-label='Close'
        >
          <svg width={10} height={10} viewBox='0 0 10 10' fill='none'>
            <path
              d='M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5'
              stroke='currentColor'
              strokeWidth='1.5'
              strokeLinecap='round'
            />
          </svg>
        </button>
      )}
      {hasTitleSection ? (
        <>
          <div className='flex items-center gap-[6px]'>
            {icon && <span className='text-[16px] leading-5 shrink-0'>{icon}</span>}
            {status && !icon && (
              <div className='shrink-0'>
                <StatusDot status={status} size={16} />
              </div>
            )}
            <div className='flex-1 min-w-0'>
              <div
                className={`flex items-start justify-between gap-[4px] ${closable && taskId ? 'pr-[24px]' : ''}`}
              >
                <div className='min-w-0 flex items-center gap-[4px]'>
                  {status && icon && (
                    <div className='shrink-0'>
                      <StatusDot status={status} size={14} />
                    </div>
                  )}
                  {title && (
                    <h3 className='min-w-0 text-[13px] font-medium leading-[20px] text-black-clear-85-v2'>
                      <TruncateWithTooltip>{title}</TruncateWithTooltip>
                    </h3>
                  )}
                </div>
                {hasHeaderExtra && (
                  <div className='shrink-0 min-w-0 max-w-[50%] overflow-hidden'>
                    {headerExtraContent}
                  </div>
                )}
              </div>
            </div>
          </div>
          {subtitle && (
            <p className='min-w-0 text-[12px] leading-[18px] text-black-clear-45-v2'>
              <TruncateWithTooltip>{subtitle}</TruncateWithTooltip>
            </p>
          )}
          {childContent && (
            <div className={`min-w-0 overflow-hidden ${status ? 'pl-[28px]' : ''}`}>
              {childContent}
            </div>
          )}
          {footerContent && <div className={footerClassName}>{footerContent}</div>}
        </>
      ) : (
        <>
          {childContent && <div className='min-w-0 overflow-hidden'>{childContent}</div>}
          {footerContent && <div className={footerClassName}>{footerContent}</div>}
        </>
      )}
    </div>
  );
}
