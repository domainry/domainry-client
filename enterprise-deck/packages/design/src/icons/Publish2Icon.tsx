import React from 'react';

export interface Publish2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Publish2Icon: React.FC<Publish2IconProps> = ({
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
        d='M21.0002 19.0005C21.4419 19.0007 21.8 19.3586 21.8 19.8003C21.7999 20.2419 21.4418 20.6 21.0002 20.6002H15.0002C14.5585 20.6002 14.2006 20.242 14.2004 19.8003C14.2004 19.3585 14.5584 19.0005 15.0002 19.0005H21.0002Z'
        fill='currentColor'
      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M19.0383 2.08257C20.807 1.53296 22.4665 3.19282 21.9172 4.96148L19.7639 11.8912C19.6328 12.3131 19.1839 12.5486 18.7619 12.4175C18.3405 12.2861 18.1045 11.8382 18.2356 11.4166L20.2727 4.85699L10.9963 14.1334L12.0324 15.9537C12.251 16.3376 12.1166 16.8259 11.7326 17.0445C11.3487 17.2629 10.8604 17.1295 10.6418 16.7457L9.41331 14.5865L3.20921 11.0552C1.46065 10.0597 1.74275 7.45707 3.66429 6.85992L19.0383 2.08257ZM4.1389 8.38726C3.55418 8.569 3.46831 9.36153 4.00022 9.6646L9.86546 13.0015L19.1428 3.72417L4.1389 8.38726Z'
        fill='currentColor'
      />
      <path
        d='M21.0002 15.0005C21.4419 15.0007 21.8 15.3586 21.8 15.8003C21.7999 16.2419 21.4418 16.6 21.0002 16.6002H15.0002C14.5585 16.6002 14.2006 16.242 14.2004 15.8003C14.2004 15.3585 14.5584 15.0005 15.0002 15.0005H21.0002Z'
        fill='currentColor'
      />
    </svg>
  );
};
