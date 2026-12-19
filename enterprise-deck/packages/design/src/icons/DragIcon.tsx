import React from 'react';

export interface DragIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DragIcon: React.FC<DragIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12 1C12.2651 1.00003 12.5195 1.10557 12.707 1.29297L15.2988 4.69727C15.5493 5.02636 15.3149 5.49984 14.9014 5.5H13V11H18.5V9.09863C18.5002 8.68517 18.9737 8.45079 19.3027 8.70117L22.707 11.293C22.8944 11.4804 23 11.7349 23 12C22.9999 12.2651 22.8944 12.5196 22.707 12.707L19.3027 15.2988C18.9736 15.549 18.5 15.3139 18.5 14.9004V13H13V18.5H14.9014C15.3149 18.5002 15.5493 18.9736 15.2988 19.3027L12.707 22.707C12.5195 22.8944 12.2651 23 12 23C11.7349 22.9999 11.4804 22.8944 11.293 22.707L8.70117 19.3027C8.45096 18.9736 8.68605 18.5 9.09961 18.5H11V13H5.5V14.9004C5.5 15.3139 5.0264 15.549 4.69727 15.2988L1.29297 12.707C1.10559 12.5196 1.0001 12.265 1 12C1.00005 11.7349 1.10559 11.4804 1.29297 11.293L4.69727 8.70117C5.02634 8.4507 5.49979 8.68514 5.5 9.09863V11H11V5.5H9.09961C8.68605 5.5 8.45096 5.0264 8.70117 4.69727L11.293 1.29297C11.4804 1.10556 11.7349 1.0001 12 1Z'
      />
    </svg>
  );
};
