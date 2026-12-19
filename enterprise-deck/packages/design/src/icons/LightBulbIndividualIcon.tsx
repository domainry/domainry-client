import React from 'react';

export interface LightBulbIndividualIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LightBulbIndividualIcon: React.FC<LightBulbIndividualIconProps> = ({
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
        d='M14.001 20.57C14.4428 20.57 14.8008 20.928 14.8008 21.3698C14.8005 21.8114 14.4427 22.1696 14.001 22.1696H10.001C9.5593 22.1696 9.20142 21.8114 9.20117 21.3698C9.20117 20.928 9.55915 20.57 10.001 20.57H14.001Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M12.001 1.86981C16.3087 1.86981 19.8006 5.36192 19.8008 9.66962C19.8008 12.3207 18.4775 14.6628 16.459 16.071L16.1699 16.2878C16.1901 16.3787 16.2021 16.473 16.2021 16.57V18.57C16.2021 19.288 15.6203 19.8698 14.9023 19.8698H9.10254C8.38457 19.8698 7.80273 19.288 7.80273 18.57V16.57C7.80274 16.4748 7.81262 16.382 7.83203 16.2927L7.37988 15.9538C5.45383 14.535 4.20117 12.2483 4.20117 9.66962C4.20132 5.36192 7.69325 1.86981 12.001 1.86981ZM9.40234 18.2702H14.6025V16.8698H9.40234V18.2702ZM12.001 3.46942C8.5769 3.46942 5.80093 6.24558 5.80078 9.66962C5.80078 11.5926 6.67561 13.3116 8.05176 14.4499L8.33398 14.6696L8.33984 14.6735L9.13379 15.2702H14.8652L15.5195 14.7761L15.543 14.7585C17.1511 13.6367 18.2012 11.7758 18.2012 9.66962C18.201 6.24558 15.4251 3.46942 12.001 3.46942Z'
        fill='currentColor'

      />
    </svg>
  );
};
