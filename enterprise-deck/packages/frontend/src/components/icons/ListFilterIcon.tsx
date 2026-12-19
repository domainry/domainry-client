/**
 * List filter icon (from list-filter.svg).
 * Three horizontal bars, uses currentColor for fill.
 */

import type React from 'react';

interface ListFilterIconProps {
  size?: number;
  className?: string;
}

export const ListFilterIcon: React.FC<ListFilterIconProps> = ({ size = 14, className }) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 14 14'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
    className={className}
    aria-hidden
  >
    <path
      fillRule='evenodd'
      clipRule='evenodd'
      d='M8.25 10.5C8.52614 10.5 8.75 10.7239 8.75 11V11.167C8.74982 11.443 8.52603 11.667 8.25 11.667H5.75C5.47397 11.667 5.25018 11.443 5.25 11.167V11C5.25 10.7239 5.47386 10.5 5.75 10.5H8.25ZM10 6.41699C10.2761 6.41699 10.5 6.64085 10.5 6.91699V7.08301C10.5 7.35915 10.2761 7.58301 10 7.58301H4C3.72386 7.58301 3.5 7.35915 3.5 7.08301V6.91699C3.5 6.64085 3.72386 6.41699 4 6.41699H10ZM12.333 2.33301C12.609 2.33301 12.8328 2.55701 12.833 2.83301V3C12.833 3.27614 12.6091 3.5 12.333 3.5H1.66699C1.39085 3.5 1.16699 3.27614 1.16699 3V2.83301C1.16717 2.55701 1.39096 2.33301 1.66699 2.33301H12.333Z'
      fill='currentColor'
    />
  </svg>
);
