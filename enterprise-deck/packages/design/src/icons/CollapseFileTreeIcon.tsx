import React from 'react';

export interface CollapseFileTreeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CollapseFileTreeIcon: React.FC<CollapseFileTreeIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'

        d='M2.66675 2.1333C2.9613 2.1333 3.19995 2.37195 3.19995 2.6665V13.3332C3.19995 13.6277 2.9613 13.8664 2.66675 13.8664C2.3722 13.8664 2.13354 13.6277 2.13354 13.3332V2.6665C2.13354 2.37195 2.3722 2.1333 2.66675 2.1333Z'
      />
      <path
        fill='currentColor'

        d='M9.62313 3.62288C9.83141 3.4146 10.1688 3.4146 10.377 3.62288C10.5853 3.83116 10.5853 4.16851 10.377 4.37679L7.51506 7.23877C7.47701 7.27685 7.46589 7.3342 7.48641 7.38395C7.50703 7.43374 7.55557 7.46659 7.60946 7.46663H13.3334C13.628 7.46663 13.8666 7.70529 13.8666 7.99984C13.8666 8.29439 13.628 8.53304 13.3334 8.53304H7.60946C7.55557 8.53308 7.50703 8.56593 7.48641 8.61572C7.46589 8.66548 7.47701 8.72282 7.51506 8.76091L10.377 11.6229C10.5853 11.8312 10.5853 12.1685 10.377 12.3768C10.1688 12.5851 9.83141 12.5851 9.62313 12.3768L5.62313 8.37679C5.41485 8.16851 5.41485 7.83116 5.62313 7.62288L9.62313 3.62288Z'
      />
    </svg>
  );
};
