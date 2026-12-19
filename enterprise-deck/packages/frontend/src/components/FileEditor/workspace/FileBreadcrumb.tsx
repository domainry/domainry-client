import React, { useMemo, useRef } from 'react';

import { BREADCRUMB_ELLIPSIS_TOKEN } from '../../../utils/breadcrumbUtils';

import './breadcrumb.css';
import { useBreadcrumbCollapse } from './useBreadcrumbCollapse';

export interface FileBreadcrumbProps {
  filePath: string;
}

const normalizePath = (filePath: string): string => {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return normalized || filePath;
};

export const FileBreadcrumb: React.FC<FileBreadcrumbProps> = ({ filePath }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // 缓存 normalizedPath，避免每次渲染都重新计算
  const normalizedPath = useMemo(() => normalizePath(filePath), [filePath]);
  // 缓存 rawSegments，防止生成新数组引用导致下游 hook 重新执行
  const rawSegments = useMemo(() => normalizedPath.split('/').filter(Boolean), [normalizedPath]);
  const segments = useBreadcrumbCollapse(rawSegments, containerRef);

  if (segments.length === 0) {
    return (
      <div className='file-breadcrumb' ref={containerRef}>
        <span className='breadcrumb-segment breadcrumb-segment--file'>{filePath || 'Root'}</span>
      </div>
    );
  }

  return (
    <div className='file-breadcrumb' ref={containerRef}>
      {segments.map((segment, index) => {
        const isEllipsis = segment === BREADCRUMB_ELLIPSIS_TOKEN;
        const isLast = index === segments.length - 1;
        return (
          <React.Fragment key={`${segment}-${index}`}>
            <span
              className={`breadcrumb-segment${isLast ? ' breadcrumb-segment--file' : ''}${isEllipsis ? ' breadcrumb-segment--ellipsis' : ''}`}
              data-segment-index={index}
            >
              {segment}
            </span>
            {!isLast && <span className='breadcrumb-separator'>›</span>}
          </React.Fragment>
        );
      })}
    </div>
  );
};

FileBreadcrumb.displayName = 'FileBreadcrumb';
