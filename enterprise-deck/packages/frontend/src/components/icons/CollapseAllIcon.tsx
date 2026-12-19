/**
 * Codicon 折叠所有图标 (\eac5)
 * 对应 VSCode 的 collapse-all 图标
 */

import React from 'react';

interface CollapseAllIconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export const CollapseAllIcon: React.FC<CollapseAllIconProps> = ({ size = 16, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox='0 0 16 16'
      fill='currentColor'
      className={className}
      xmlns='http://www.w3.org/2000/svg'
    >
      {/* VSCode Codicon collapse-all 路径 */}
      <path d='M9 9H4v1h5V9z' />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M5 3l1-1h7l1 1v7l-1 1h-2v2l-1 1H3l-1-1V6l1-1h2V3zm1 2h4l1 1v4h2V3H6v2zm4 1H3v7h7V6z'
      />
    </svg>
  );
};
