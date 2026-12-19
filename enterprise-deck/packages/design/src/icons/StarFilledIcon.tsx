import React from 'react';

export interface StarFilledIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const StarFilledIcon: React.FC<StarFilledIconProps> = ({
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
      viewBox='0 0 12 12'
      {...props}
    >
      <path
        fill='currentColor'
        d='M5.208 1.458c.348-.611 1.236-.611 1.584 0l1.16 2.038 2.318.463c.694.138.969.974.49 1.49L9.16 7.172l.271 2.324c.081.696-.637 1.213-1.281.921L6 9.443l-2.15.974c-.643.292-1.362-.225-1.28-.921l.27-2.324-1.599-1.723c-.48-.515-.205-1.351.49-1.49l2.316-.463z'
      />
    </svg>
  );
};
