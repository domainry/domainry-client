import React from 'react';

const EARTH_ICON_PATH =
  'M12 2C17.5227 2.00011 21.9999 6.4773 22 12C21.9999 17.5227 17.5227 21.9999 12 22C6.47722 22 2.00011 17.5228 2 12C2.0001 6.47724 6.47721 2 12 2ZM9.21582 12.7998C9.29057 14.9397 9.65989 16.833 10.2002 18.2139C10.5045 18.9914 10.847 19.5666 11.1865 19.9336C11.525 20.2994 11.8006 20.3993 12 20.3994C12.1995 20.3994 12.4757 20.2997 12.8145 19.9336C13.154 19.5666 13.4965 18.9915 13.8008 18.2139C14.3411 16.833 14.7104 14.9397 14.7852 12.7998H9.21582ZM3.6377 12.7998C3.9514 16.1204 6.19867 18.8759 9.24121 19.9336C9.04615 19.5846 8.8688 19.2028 8.70996 18.7969C8.08545 17.2008 7.69028 15.1023 7.61523 12.7998H3.6377ZM16.3857 12.7998C16.3107 15.1023 15.9155 17.2008 15.291 18.7969C15.1322 19.2027 14.9538 19.5837 14.7588 19.9326C17.8009 18.8748 20.0477 16.1202 20.3613 12.7998H16.3857ZM9.24316 4.06445C6.19956 5.12174 3.95153 7.87879 3.6377 11.2002H7.61523C7.6903 8.89779 8.08546 6.79914 8.70996 5.20312C8.86918 4.79625 9.04755 4.41407 9.24316 4.06445ZM12 3.59961C11.8006 3.59974 11.525 3.70059 11.1865 4.06641C10.847 4.43344 10.5045 5.0085 10.2002 5.78613C9.65988 7.16696 9.29059 9.06035 9.21582 11.2002H14.7852C14.7104 9.06037 14.3411 7.16695 13.8008 5.78613C13.4965 5.00857 13.154 4.43345 12.8145 4.06641C12.4758 3.70035 12.1995 3.59961 12 3.59961ZM14.7578 4.06543C14.9533 4.41486 15.1319 4.79655 15.291 5.20312C15.9155 6.79913 16.3107 8.89781 16.3857 11.2002H20.3613C20.0476 7.87931 17.8005 5.12309 14.7578 4.06543Z';
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export interface EarthIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

function createEarthIconElement(size: number | string = 24): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('xmlns', SVG_NAMESPACE);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('viewBox', '0 0 24 24');

  const path = document.createElementNS(SVG_NAMESPACE, 'path');
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute('clip-rule', 'evenodd');
  path.setAttribute('d', EARTH_ICON_PATH);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);

  return svg;
}

const EarthIconComponent: React.FC<EarthIconProps> = ({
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
        fillRule='evenodd'
        clipRule='evenodd'
        d={EARTH_ICON_PATH}
        fill='currentColor'
      />
    </svg>
  );
};

export const EarthIcon = Object.assign(EarthIconComponent, {
  createElement: createEarthIconElement,
});
