import React from 'react';

interface FileTypeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

interface FileTypeBadgeProps extends FileTypeIconProps {
  label: string;
  color: string;
}

const FileTypeBadgeIcon: React.FC<FileTypeBadgeProps> = ({
  size = 24,
  className = '',
  label,
  color,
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
        fill='#fff'
        stroke='currentColor'
        d='M6.5 2.75h7.95c.2 0 .39.08.53.22l2.8 2.8c.14.14.22.33.22.53v14.2a.75.75 0 0 1-.75.75H6.5a.75.75 0 0 1-.75-.75v-17c0-.41.34-.75.75-.75Z'
      />
      <path fill='currentColor' d='M14 2.9v3.35c0 .41.34.75.75.75h3.1z' />
      <rect width='13' height='7' x='5.5' y='10.5' fill={color} rx='2' />
      <text
        x='12'
        y='15.55'
        fill='#fff'
        fontFamily='Inter, sans-serif'
        fontSize='4.6'
        fontWeight='700'
        letterSpacing='.1'
        textAnchor='middle'
      >
        {label}
      </text>
    </svg>
  );
};

export const FilePdfIcon: React.FC<FileTypeIconProps> = props => (
  <FileTypeBadgeIcon color='#E5484D' label='PDF' {...props} />
);

export const FileMarkdownIcon: React.FC<FileTypeIconProps> = props => (
  <FileTypeBadgeIcon color='#4C6FFF' label='MD' {...props} />
);

export const FileWordIcon: React.FC<FileTypeIconProps> = props => (
  <FileTypeBadgeIcon color='#2F6FED' label='DOC' {...props} />
);

export const FilePresentationIcon: React.FC<FileTypeIconProps> = props => (
  <FileTypeBadgeIcon color='#F97316' label='PPT' {...props} />
);

export const FileSpreadsheetIcon: React.FC<FileTypeIconProps> = props => (
  <FileTypeBadgeIcon color='#16A34A' label='XLS' {...props} />
);

export const FileArchiveIcon: React.FC<FileTypeIconProps> = props => (
  <FileTypeBadgeIcon color='#8B5CF6' label='ZIP' {...props} />
);
