import React from 'react';

export interface NewtaskIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const NewtaskIcon: React.FC<NewtaskIconProps> = ({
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

        d='M12 8.2a.8.8 0 0 1 .8.8v2.2H15a.8.8 0 1 1-.001 1.6h-2.2V15a.8.8 0 0 1-1.599 0v-2.2H9A.8.8 0 1 1 9 11.2h2.2V9a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 2.35c5.441 0 10 4.264 10 9.7 0 5.438-4.559 9.7-10 9.7-1.521 0-2.969-.33-4.267-.925-.731.153-1.635.219-2.35.248a30 30 0 0 1-1.378.025l-.088-.001h-.033a.802.802 0 0 1-.779-.907v-.006l.003-.018.01-.068a68 68 0 0 1 .158-1.085c.083-.537.19-1.185.3-1.734A9.45 9.45 0 0 1 2 12.051c0-5.438 4.558-9.7 10-9.7m0 1.6c-4.62 0-8.4 3.608-8.4 8.1 0 1.708.547 3.29 1.48 4.594a.8.8 0 0 1 .129.64 33 33 0 0 0-.352 1.972l-.035.234q.232-.005.496-.015c.81-.034 1.714-.11 2.302-.265l.142-.024a.8.8 0 0 1 .417.08A8.6 8.6 0 0 0 12 20.15c4.62 0 8.399-3.607 8.4-8.1 0-4.492-3.78-8.1-8.4-8.1'
        clipRule='evenodd'
      />
    </svg>
  );
};
