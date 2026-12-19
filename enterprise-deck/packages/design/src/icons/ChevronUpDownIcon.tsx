import React from 'react';

export interface ChevronUpDownIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ChevronUpDownIcon: React.FC<ChevronUpDownIconProps> = ({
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
        d='M10.3162 9.60711C10.5382 9.41384 10.8753 9.43734 11.0688 9.65919C11.2621 9.88127 11.2387 10.2183 11.0167 10.4118L8.35001 12.7354C8.14926 12.9101 7.85024 12.9101 7.64949 12.7354L4.98282 10.4118C4.76096 10.2183 4.73744 9.88121 4.93074 9.65919C5.12414 9.43725 5.46127 9.41396 5.68334 9.60711L7.91186 11.5492C7.96206 11.5929 8.03744 11.5929 8.08764 11.5492L10.3162 9.60711Z'
      />
      <path
        fill='currentColor'
        d='M7.64884 3.26466C7.84975 3.08914 8.14969 3.08924 8.35066 3.26466L11.0173 5.59799C11.2389 5.79186 11.2618 6.12892 11.0681 6.3506C10.8742 6.57216 10.5372 6.59504 10.3155 6.40138L8.08764 4.45216C8.04992 4.41927 7.99816 4.4109 7.95353 4.42742L7.91186 4.45216L5.684 6.40138C5.46232 6.59503 5.12591 6.57216 4.93204 6.3506C4.73825 6.12892 4.76056 5.79191 4.98217 5.59799L7.64884 3.26466Z'
      />
    </svg>
  );
};
