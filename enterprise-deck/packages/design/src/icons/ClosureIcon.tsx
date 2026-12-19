import React from 'react';

export interface ClosureIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ClosureIcon: React.FC<ClosureIconProps> = ({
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

        d='M17.2339 5.63275C17.5463 5.32033 18.0523 5.32033 18.3647 5.63275C18.6771 5.94517 18.6771 6.4512 18.3647 6.76361L13.1284 11.999L18.3657 17.2363C18.6777 17.5486 18.6777 18.0548 18.3657 18.3671C18.0534 18.6795 17.5473 18.6793 17.2348 18.3671L11.9975 13.1298L6.76805 18.3603C6.45561 18.6723 5.94948 18.6725 5.63719 18.3603C5.3249 18.048 5.32517 17.5419 5.63719 17.2294L10.8667 11.999L5.63719 6.77045C5.32515 6.45805 5.32503 5.95191 5.63719 5.63959C5.94961 5.32717 6.45661 5.32717 6.76902 5.63959L11.9975 10.8681L17.2339 5.63275Z'
      />
    </svg>
  );
};
