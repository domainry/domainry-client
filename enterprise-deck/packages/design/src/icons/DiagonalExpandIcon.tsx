import type React from 'react';

export interface DiagonalExpandIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DiagonalExpandIcon: React.FC<DiagonalExpandIconProps> = ({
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
        d='M3.90723 13.5068C4.34905 13.5068 4.70703 13.8648 4.70703 14.3066V18.376L9.1416 13.9414C9.45399 13.629 9.96003 13.6291 10.2725 13.9414C10.5846 14.2538 10.5848 14.7599 10.2725 15.0723L5.83789 19.5068H9.90723C10.3491 19.5068 10.707 19.8648 10.707 20.3066C10.7069 20.7484 10.349 21.1064 9.90723 21.1064H3.90723C3.70268 21.1065 3.49801 21.0282 3.3418 20.8721C3.18573 20.716 3.10752 20.5111 3.10742 20.3066V14.3066C3.10742 13.8648 3.4654 13.5068 3.90723 13.5068Z'
      />
      <path
        fill='currentColor'
        d='M20.3066 3.10645C20.5113 3.10642 20.7158 3.18556 20.8721 3.3418C21.028 3.49785 21.1063 3.70189 21.1064 3.90625V9.90625C21.1064 10.3481 20.7485 10.7061 20.3066 10.7061C19.8648 10.7061 19.5068 10.3481 19.5068 9.90625V5.83789L15.0723 10.2725C14.7599 10.5845 14.2538 10.5845 13.9414 10.2725C13.6291 9.96014 13.6293 9.45404 13.9414 9.1416L18.377 4.70605H14.3066C13.8648 4.70605 13.5068 4.34808 13.5068 3.90625C13.507 3.46456 13.8649 3.10645 14.3066 3.10645H20.3066Z'
      />
    </svg>
  );
};
