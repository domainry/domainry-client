import React from 'react';

export interface ModelsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ModelsIcon: React.FC<ModelsIconProps> = ({ size = 24, className = '', ...props }) => {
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

        fillRule='evenodd'
        d='M10.158 2.506a3.8 3.8 0 0 1 3.684 0l5.66 3.137a3.8 3.8 0 0 1 1.958 3.324v6.066a3.8 3.8 0 0 1-1.958 3.323l-5.66 3.138c-.33.183-.682.31-1.042.388v.018h-.076a3.8 3.8 0 0 1-1.448 0H11.2v-.018a3.8 3.8 0 0 1-1.042-.388l-5.66-3.138a3.8 3.8 0 0 1-1.958-3.323V8.967c0-1.381.75-2.654 1.958-3.324zM4.148 8.79q-.008.088-.008.178v6.066a2.2 2.2 0 0 0 1.133 1.923l5.66 3.138q.131.072.267.124v-7.357zM12.8 12.86v7.357q.136-.052.266-.124l5.66-3.138a2.2 2.2 0 0 0 1.134-1.923V8.967q-.001-.09-.008-.178zm.266-8.955a2.2 2.2 0 0 0-2.132 0l-5.66 3.136a2.2 2.2 0 0 0-.423.306L12 11.475l7.148-4.127a2.2 2.2 0 0 0-.421-.306z'
        clipRule='evenodd'
      />
    </svg>
  );
};
