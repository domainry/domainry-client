import React from 'react';

export interface FolderFullIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const FolderFullIcon: React.FC<FolderFullIconProps> = ({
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
      viewBox='0 0 17 15'
      {...props}
    >
      <path
        fill='currentColor'

        d='M5.44849 0.00952148C5.84016 0.0540183 6.20135 0.25187 6.45044 0.563232L6.55737 0.697266C6.55922 0.699549 6.5614 0.701564 6.56323 0.703857L7.4436 1.80469C7.47918 1.84916 7.53314 1.87499 7.59009 1.875H15C15.8284 1.875 16.5 2.54657 16.5 3.375V12.75L16.4919 12.9031C16.4204 13.6092 15.8592 14.1704 15.1531 14.2419L15 14.25H1.5L1.34692 14.2419C0.64076 14.1704 0.0796496 13.6092 0.00805664 12.9031L0 12.75V1.5C1.20798e-07 0.671573 0.671573 0 1.5 0H5.2793L5.44849 0.00952148ZM2.625 5.71875C2.41789 5.71875 2.25 5.88664 2.25 6.09375V6.65625C2.25 6.86336 2.41789 7.03125 2.625 7.03125H13.875C14.0821 7.03125 14.25 6.86336 14.25 6.65625V6.09375C14.25 5.88664 14.0821 5.71875 13.875 5.71875H2.625Z'
      />
    </svg>
  );
};
