import React from 'react';

export interface SidebarChannelsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SidebarChannelsIcon: React.FC<SidebarChannelsIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'
        d='M13.119 2.826c.206-.215.535-.212.719.011 2.438 2.969 2.438 7.359 0 10.327-.184.223-.512.226-.719.01-.205-.213-.207-.568-.014-.81l.182-.241c1.765-2.434 1.764-5.81 0-8.245l-.182-.24c-.193-.243-.191-.598.014-.812M2.162 2.837c.183-.223.512-.226.718-.01.205.214.207.569.014.811-2.008 2.53-2.008 6.201.003 8.73.19.24.19.59-.014.803-.208.217-.54.214-.724-.01-2.436-2.97-2.434-7.356.003-10.324'
      />
      <path
        fill='currentColor'
        d='M4.364 4.674c.18-.22.506-.214.706.009.172.193.187.49.06.73l-.062.099a4.06 4.06 0 0 0 0 4.904c.19.253.199.608.002.829-.2.223-.526.229-.706.01a5.195 5.195 0 0 1 0-6.58M10.929 4.683c.2-.223.527-.229.706-.009a5.195 5.195 0 0 1 0 6.58c-.18.22-.506.214-.706-.009-.197-.22-.188-.576.002-.829a4.06 4.06 0 0 0 0-4.904c-.19-.253-.2-.609-.002-.83'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M8 5.766c1.149 0 2.09.939 2.147 2.12l.003.115c0 1.234-.964 2.233-2.15 2.233-1.15 0-2.09-.938-2.148-2.119l-.002-.114c0-1.235.963-2.234 2.15-2.235m0 1.098c-.606 0-1.096.51-1.096 1.137 0 .626.49 1.136 1.095 1.136l.112-.006c.553-.058.983-.543.984-1.13 0-.588-.431-1.073-.984-1.131z'
        clipRule='evenodd'
      />
    </svg>
  );
};
