import React from 'react';

export interface LassoSelectIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LassoSelectIcon: React.FC<LassoSelectIconProps> = ({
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

        fillRule='evenodd'
        d='M12.402 12.148c-.053-.9.941-1.453 1.68-.97l7.429 4.876c.83.545.549 1.813-.42 1.973l-3.666.607a.34.34 0 0 0-.208.119l-2.361 2.853c-.622.751-1.86.366-1.92-.625zm2.051 7.434 1.531-1.85c.299-.36.719-.6 1.18-.676l2.361-.391-5.464-3.586z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 2c2.7 0 5.173.832 6.99 2.214C20.805 5.596 22 7.564 22 9.8a6.3 6.3 0 0 1-.442 2.307.8.8 0 1 1-1.489-.586c.216-.549.33-1.126.33-1.721 0-1.63-.866-3.163-2.379-4.314S14.381 3.6 12 3.6s-4.508.735-6.021 1.886S3.599 8.17 3.599 9.8c0 .942.288 1.846.82 2.665a2.8 2.8 0 0 1 4.123 2.983q.813.274 1.709.416a.8.8 0 0 1-.248 1.581 12 12 0 0 1-2.224-.57 2.8 2.8 0 0 1-1.18.707c.001 1.06.363 2.09 1.026 2.919a.8.8 0 0 1-1.25.999A6.28 6.28 0 0 1 5 17.582 2.8 2.8 0 0 1 3 14.9c0-.448.108-.872.296-1.248C2.48 12.53 2 11.215 2 9.8c0-2.236 1.193-4.204 3.01-5.586S9.3 2 12 2M5.8 13.7a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4'
        clipRule='evenodd'
      />
    </svg>
  );
};
