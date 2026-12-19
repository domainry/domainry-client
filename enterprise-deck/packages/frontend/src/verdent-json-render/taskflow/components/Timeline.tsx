import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { TimelineProps } from '../catalog';

import { StatusDot } from './shared';

export function Timeline({ element }: ComponentRenderProps<TimelineProps>) {
  const {
    events = [],
    style: customStyle,
    className: customClassName,
  } = element.props ?? { events: [] };

  if (events.length === 0) return null;

  return (
    <div
      className={`flex flex-col ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {events.map((event, i) => {
        const isLast = i === events.length - 1;
        return (
          <div key={i} className='flex gap-3'>
            <div className='flex flex-col items-center'>
              <div className='shrink-0 mt-[3px]'>
                <StatusDot status={event.status ?? 'todo'} size={14} />
              </div>
              {!isLast && <div className='w-[1.5px] flex-1 min-h-[16px] bg-black-clear-10-v2' />}
            </div>
            <div className={`flex flex-col min-w-0 ${isLast ? 'pb-0' : 'pb-4'}`}>
              <div className='flex items-center min-w-0 gap-2'>
                <span className='min-w-0 flex-1 text-[13px] font-medium leading-[18px] text-black-clear-85-v2 truncate'>
                  {event.title}
                </span>
                {event.timestamp && (
                  <span className='shrink-0 text-[11px] leading-[14px] text-black-clear-35-v2 tabular-nums'>
                    {event.timestamp}
                  </span>
                )}
              </div>
              {event.description && (
                <p className='mt-0.5 text-[12px] leading-[18px] text-black-clear-45-v2'>
                  {event.description}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
