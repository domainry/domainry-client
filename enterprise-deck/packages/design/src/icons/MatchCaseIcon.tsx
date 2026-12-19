import React from 'react';

export interface MatchCaseIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MatchCaseIcon: React.FC<MatchCaseIconProps> = ({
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

        fillRule='evenodd'
        d='M21.6 8.2a.8.8 0 0 1 .8.8v8.4a.8.8 0 0 1-1.6 0v-.536a5 5 0 1 1 0-7.33V9a.8.8 0 0 1 .8-.8m-4.2 1.6a3.4 3.4 0 1 0 .002 6.801A3.4 3.4 0 0 0 17.4 9.8M6.843 3.2a.8.8 0 0 1 .236.05l.041.017a1 1 0 0 1 .135.075l.018.013q.048.036.09.08.122.118.187.285l5 13.4a.8.8 0 0 1-1.5.56L9.902 14.6H3.699L2.55 17.68a.8.8 0 0 1-1.5-.56l5-13.4a.8.8 0 0 1 .26-.353l.024-.018a1 1 0 0 1 .112-.066l.021-.01.012-.006.042-.017a.8.8 0 0 1 .322-.05M4.296 13h5.008L6.799 6.29z'
        clipRule='evenodd'
      />
    </svg>
  );
};
