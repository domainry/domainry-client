import React from 'react';

export interface AppleIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AppleIcon: React.FC<AppleIconProps> = ({ size = 24, className = '', ...props }) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 14 14'
      {...props}
    >
      <path
        fill='currentColor'
        d='M6.81 4.213c-.512 0-1.303-.58-2.136-.56C3.575 3.667 2.567 4.29 2 5.277c-1.14 1.981-.294 4.907.82 6.517.545.784 1.19 1.666 2.043 1.638.82-.035 1.127-.532 2.121-.532.987 0 1.267.532 2.135.511.882-.014 1.442-.798 1.981-1.589.623-.91.882-1.792.896-1.84-.02-.008-1.715-.659-1.736-2.619-.014-1.638 1.337-2.422 1.4-2.457-.77-1.127-1.953-1.253-2.366-1.28-1.078-.085-1.98.587-2.485.587m1.82-1.652c.454-.546.755-1.309.671-2.065-.65.028-1.435.434-1.904.98-.42.483-.784 1.26-.686 2.002.721.056 1.463-.37 1.918-.917'
      />
    </svg>
  );
};
