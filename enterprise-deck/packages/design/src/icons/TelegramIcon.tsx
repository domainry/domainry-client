import React from 'react';

export interface TelegramIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TelegramIcon: React.FC<TelegramIconProps> = ({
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
        d='M23.202 11.951c0 6.077-4.923 11-11 11s-11-4.923-11-11 4.923-11 11-11 11 4.923 11 11'
      />
      <path
        fill='currentColor'
        d='m18.163 7.044-2.114 10.184h.001c-.158.72-.575.895-1.164.558l-3.22-2.425-1.552 1.528c-.172.177-.317.324-.647.324l.23-3.351 5.965-5.51c.259-.236-.058-.369-.403-.133l-7.374 4.746-3.177-1.014c-.69-.22-.704-.705.144-1.043l12.42-4.893c.574-.22 1.077.132.89 1.029'
      />
    </svg>
  );
};
