import React from 'react';

export interface GiftBoxIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GiftBoxIcon: React.FC<GiftBoxIconProps> = ({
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
        d='M14.602 3.044c.969-.295 1.95-.323 2.767-.078.813.243 1.562.8 1.779 1.717.21.896-.18 1.756-.747 2.396-.027.03-.056.058-.085.088A3.802 3.802 0 0 1 21 10.8v6.4a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2v-6.4a3.801 3.801 0 0 1 2.687-3.634c-.028-.03-.057-.057-.083-.087-.568-.64-.957-1.5-.747-2.396.217-.917.966-1.474 1.779-1.717.816-.245 1.798-.217 2.766.078 1.142.348 2.054 1.026 2.6 1.85.546-.824 1.459-1.502 2.6-1.85ZM12.8 19.399h4.4a2.2 2.2 0 0 0 2.2-2.199v-2.4h-6.6v4.6ZM4.6 17.2a2.2 2.2 0 0 0 2.2 2.2h4.4v-4.6H4.6v2.4Zm8.2-4h6.6v-2.4a2.2 2.2 0 0 0-2.2-2.2h-4.4v4.6Zm-6-4.6a2.2 2.2 0 0 0-2.2 2.2v2.4h6.6V8.6H6.8Zm2.136-4.026c-.724-.22-1.38-.213-1.841-.075-.466.14-.637.369-.68.55-.048.205.014.55.385.968.347.392.901.76 1.588.983h2.576v-.291c.021-.674-.577-1.693-2.028-2.135ZM16.91 4.5c-.462-.138-1.117-.145-1.84.075-1.452.442-2.05 1.461-2.029 2.135V7h2.576c.686-.222 1.24-.59 1.588-.982.371-.418.433-.763.385-.967-.043-.182-.215-.412-.68-.551Z'
        clipRule='evenodd'
      />
    </svg>
  );
};
