import React from 'react';

export interface ChatInprogressIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ChatInprogressIcon: React.FC<ChatInprogressIconProps> = ({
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
        d='M3.5 2.625A2.375 2.375 0 0 0 1.125 5v12.5A2.375 2.375 0 0 0 3.5 19.875h13.017l4.574 2.613c.114.066.25.083.378.05l1.036-.278a.5.5 0 0 0 .37-.483V5A2.375 2.375 0 0 0 20.5 2.625zm12.6 6.876a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3m-4.101 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3m-4.1 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3'
        clipRule='evenodd'
      />
    </svg>
  );
};
