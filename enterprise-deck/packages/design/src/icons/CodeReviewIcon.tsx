import React from 'react';

export interface CodeReviewIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CodeReviewIcon: React.FC<CodeReviewIconProps> = ({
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

        d='M9.435 9.435a.8.8 0 1 1 1.13 1.13L9.131 12l1.434 1.435a.8.8 0 1 1-1.13 1.13l-2-2a.8.8 0 0 1 0-1.13l2-2Zm4 0a.8.8 0 0 1 1.13 0l2 2a.8.8 0 0 1 0 1.13l-2 2a.8.8 0 1 1-1.13-1.13L14.869 12l-1.434-1.435a.8.8 0 0 1 0-1.13Z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 2.35c5.441 0 10 4.264 10 9.7 0 5.438-4.559 9.7-10 9.7-1.521 0-2.969-.33-4.267-.925-.731.153-1.635.219-2.35.248a29.963 29.963 0 0 1-1.378.025l-.088-.001h-.033a.802.802 0 0 1-.779-.907v-.006l.003-.018.01-.068a68.284 68.284 0 0 1 .158-1.085c.083-.537.19-1.185.3-1.734A9.454 9.454 0 0 1 2 12.051c0-5.438 4.558-9.7 10-9.7Zm0 1.6c-4.62 0-8.4 3.608-8.4 8.1 0 1.708.547 3.29 1.48 4.594a.8.8 0 0 1 .129.64 33.208 33.208 0 0 0-.352 1.972l-.035.234c.154-.003.321-.008.496-.015.81-.034 1.714-.11 2.302-.265l.142-.024a.802.802 0 0 1 .417.08A8.618 8.618 0 0 0 12 20.15c4.62 0 8.399-3.607 8.4-8.1 0-4.492-3.78-8.1-8.4-8.1Z'
        clipRule='evenodd'
      />
    </svg>
  );
};
