import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { CodeBlockProps } from '../catalog';

export function CodeBlock({ element }: ComponentRenderProps<CodeBlockProps>) {
  const {
    code = '',
    language,
    title,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { code: '' };

  return (
    <div
      className={`flex flex-col rounded-[6px] bg-background-manger-modal-v2 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {(title || language) && (
        <div className='flex items-center bg-[var(--color-black-clear-4-v2)] border-[0.5px] border-[var(--color-black-clear-4-v2)] rounded-t-[4px]'>
          {title && (
            <div className='flex-1 min-w-0 px-[12px] py-[6px]'>
              <span className='block truncate text-[13px] font-medium leading-[20px] text-black-clear-85-v2 whitespace-nowrap'>
                {title}
              </span>
            </div>
          )}
          {language && (
            <div className='shrink-0 px-[10px] py-[6px]'>
              <span className='block max-w-[120px] truncate text-[12px] font-normal leading-[18px] text-black-clear-45-v2 whitespace-nowrap'>
                {language}
              </span>
            </div>
          )}
        </div>
      )}
      <div className='border-b-[0.5px] border-l-[0.5px] border-r-[0.5px] border-[var(--color-black-clear-4-v2)] rounded-b-[4px]'>
        <pre className='p-[12px] overflow-x-auto'>
          <code className='text-[13px] font-medium leading-[20px] text-black-clear-85-v2 whitespace-pre'>
            {code}
          </code>
        </pre>
      </div>
    </div>
  );
}
