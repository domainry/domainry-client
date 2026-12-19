import React from 'react';

export interface ChatReplyIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ChatReplyIcon: React.FC<ChatReplyIconProps> = ({
  size = 12,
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
      viewBox='0 0 12 12'
      {...props}
    >
      <path
        fill='currentColor'
        fillRule='evenodd'
        clipRule='evenodd'
        d='M10.25 1.3125C10.9058 1.3125 11.4375 1.84416 11.4375 2.5V8.75C11.4375 9.40584 10.9058 9.9375 10.25 9.9375H3.7417L1.45459 11.2441C1.39736 11.2768 1.32929 11.2856 1.26562 11.2686L0.747559 11.1299C0.63845 11.1005 0.562578 11.0017 0.5625 10.8887V2.5C0.5625 1.84416 1.09416 1.3125 1.75 1.3125H10.25ZM3.9502 4.75049C3.53604 4.75055 3.2002 5.08632 3.2002 5.50049C3.20033 5.91455 3.53612 6.25042 3.9502 6.25049C4.36433 6.25049 4.70006 5.91459 4.7002 5.50049C4.7002 5.08627 4.36441 4.75049 3.9502 4.75049ZM6.00049 4.75049C5.58627 4.75049 5.25049 5.08627 5.25049 5.50049C5.25062 5.91459 5.58636 6.25049 6.00049 6.25049C6.41454 6.25039 6.75036 5.91453 6.75049 5.50049C6.75049 5.08634 6.41462 4.75059 6.00049 4.75049ZM8.05029 4.75049C7.63608 4.75049 7.30029 5.08627 7.30029 5.50049C7.30042 5.91459 7.63616 6.25049 8.05029 6.25049C8.46443 6.25049 8.80016 5.91459 8.80029 5.50049C8.80029 5.08627 8.46451 4.75049 8.05029 4.75049Z'
      />
    </svg>
  );
};
