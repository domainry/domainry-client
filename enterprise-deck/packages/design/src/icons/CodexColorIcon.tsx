import React from 'react';

export interface CodexColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CodexColorIcon: React.FC<CodexColorIconProps> = ({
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
        fill='url(#codex-color-paint0_linear_12568_19161)'
        fillRule='evenodd'
        d='M8.412 1.42a5.6 5.6 0 0 1 2.792-.38q1.833.21 3.267 1.557a.1.1 0 0 0 .098.027q1.936-.475 3.723.336l.057.027.142.07q1.866.967 2.675 2.931.382.934.385 1.95a5.2 5.2 0 0 1-.165 1.494.15.15 0 0 0 .037.142 5.5 5.5 0 0 1 1.447 2.65q.528 2.615-1.085 4.712l-.167.202a5.56 5.56 0 0 1-2.69 1.696.15.15 0 0 0-.098.094c-.234.675-.469 1.25-.905 1.826-1.099 1.45-2.715 2.257-4.536 2.247q-2.175-.011-3.859-1.592a.13.13 0 0 0-.128-.029c-.475.153-.953.175-1.47.17a5.4 5.4 0 0 1-2.38-.57 5.55 5.55 0 0 1-1.966-1.633c-.186-.247-.37-.479-.505-.753a7 7 0 0 1-.454-1.176 5.6 5.6 0 0 1-.016-2.808.2.2 0 0 0 .008-.068.1.1 0 0 0-.034-.059 5.5 5.5 0 0 1-1.265-2.019 4.8 4.8 0 0 1-.306-1.456 6.3 6.3 0 0 1 .173-1.954q.618-2.04 2.362-3.202.388-.26.735-.402.393-.164.79-.279a.12.12 0 0 0 .08-.08c.2-.719.544-1.39 1.011-1.973A5.54 5.54 0 0 1 8.412 1.42m-.737 7.195a.778.778 0 1 0-1.35.772l1.552 2.718-1.547 2.61a.778.778 0 0 0 1.338.793l1.779-3a.78.78 0 0 0 .006-.782zm4.992 5.72a.778.778 0 0 0 0 1.554h4.444a.778.778 0 0 0 0-1.554z'
        clipRule='evenodd'
      />
      <defs>
        <linearGradient
          id='codex-color-paint0_linear_12568_19161'
          x1='12'
          x2='12'
          y1='1'
          y2='23.001'
          gradientUnits='userSpaceOnUse'
        >
          <stop stopColor='#aea7ff' />
          <stop offset='1' stopColor='#4754ff' />
        </linearGradient>
      </defs>
    </svg>
  );
};
