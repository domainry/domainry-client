import React from 'react';

export interface SidebarNewTaskDraftIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SidebarNewTaskDraftIcon: React.FC<SidebarNewTaskDraftIconProps> = ({
  size = 24,
  className = '',
  ...props
}) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 24 24'
      {...props}
    >
      <path
        fill='currentColor'
        d='M11.003 3.492a.768.768 0 0 1 .16 1.526c-3.774.394-6.646 3.403-6.646 6.981 0 1.59.562 3.06 1.518 4.242a.77.77 0 0 1 .157.625q-.132.693-.334 1.36a.15.15 0 0 0 .166.191 14 14 0 0 0 1.706-.37.77.77 0 0 1 .572.06 7.8 7.8 0 0 0 3.698.917c3.87 0 7.003-2.744 7.433-6.202a.767.767 0 0 1 1.521.188c-.532 4.284-4.369 7.547-8.954 7.547a9.4 9.4 0 0 1-4.096-.93.2.2 0 0 0-.05-.015l-.052.004c-.993.257-2.015.416-3.088.482a.768.768 0 0 1-.764-1.04c.268-.697.495-1.384.653-2.076a.15.15 0 0 0-.026-.122A8.23 8.23 0 0 1 2.983 12c0-4.442 3.544-8.04 8.02-8.508'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M15.812 4.582a2.712 2.712 0 0 1 3.833 3.834l-4.635 4.636a4.43 4.43 0 0 1-2.508 1.254l-1.998.286a.767.767 0 0 1-.868-.868l.286-1.998c.136-.95.576-1.83 1.254-2.508zm2.75 1.084a1.18 1.18 0 0 0-1.667 0l-4.635 4.636a2.9 2.9 0 0 0-.82 1.64l-.113.789a.15.15 0 0 0 .042.128.15.15 0 0 0 .128.042l.788-.113a2.9 2.9 0 0 0 1.64-.82l4.636-4.636c.46-.46.46-1.206 0-1.666'
        clipRule='evenodd'
      />
    </svg>
  );
};
