import React from 'react';

export interface PinInprogressIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PinInprogressIcon: React.FC<PinInprogressIconProps> = ({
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
        d='M12.7532 3.5092C14.1359 1.6464 16.8509 1.44722 18.4915 3.08733L20.928 5.52385C22.5686 7.16459 22.3685 9.87951 20.5052 11.2621L17.4271 13.5463C17.1576 13.7464 16.9837 14.0504 16.9486 14.3842L16.6927 16.8197C16.6279 17.4346 16.3987 18.021 16.0296 18.517C14.7738 20.2042 12.3128 20.3841 10.8255 18.8969L8.60676 16.6781L4.07551 21.2104C3.76309 21.5228 3.25707 21.5228 2.94465 21.2104C2.63246 20.8979 2.63231 20.3919 2.94465 20.0795L7.4759 15.5473L5.23566 13.3071C3.75723 11.8283 3.90315 9.38925 5.54719 8.09709C6.04522 7.70583 6.64142 7.45705 7.26984 7.37834L9.63996 7.08244C9.96496 7.04182 10.2601 6.8698 10.4554 6.60686L12.7532 3.5092Z'
        fill='currentColor'

      />
    </svg>
  );
};
