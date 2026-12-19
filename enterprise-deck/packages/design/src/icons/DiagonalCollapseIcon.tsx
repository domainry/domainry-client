import type React from 'react';

export interface DiagonalCollapseIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DiagonalCollapseIcon: React.FC<DiagonalCollapseIconProps> = ({
  size = 24,
  className = '',
  ...props
}) => {
  const sizeProps = { width: size, height: size };

  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon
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
        d='M9.90723 13.5068C10.1118 13.5068 10.3164 13.5851 10.4727 13.7412C10.6288 13.8974 10.707 14.1021 10.707 14.3066V20.3066C10.707 20.7485 10.349 21.1064 9.90723 21.1064C9.46541 21.1064 9.10744 20.7485 9.10742 20.3066V16.2373L4.67285 20.6719C4.36046 20.9843 3.85442 20.9842 3.54199 20.6719C3.2297 20.3594 3.22961 19.8534 3.54199 19.541L7.97656 15.1064H3.90723C3.46541 15.1064 3.10744 14.7485 3.10742 14.3066C3.10742 13.8648 3.4654 13.5068 3.90723 13.5068H9.90723Z'
      />
      <path
        fill='currentColor'
        d='M14.3057 3.10645C14.7473 3.10645 15.1052 3.46462 15.1055 3.90625V7.97559L19.54 3.54102C19.8524 3.22882 20.3585 3.22881 20.6709 3.54102C20.9833 3.85338 20.9832 4.35944 20.6709 4.67188L16.2363 9.10645H20.3057C20.7473 9.10645 21.1052 9.46462 21.1055 9.90625C21.1055 10.3481 20.7475 10.7061 20.3057 10.7061H14.3057C14.101 10.7061 13.8965 10.6279 13.7402 10.4717C13.5841 10.3154 13.5058 10.1109 13.5059 9.90625V3.90625C13.5061 3.46462 13.864 3.10645 14.3057 3.10645Z'
      />
    </svg>
  );
};
