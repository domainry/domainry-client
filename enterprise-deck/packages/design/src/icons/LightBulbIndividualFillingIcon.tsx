import React from 'react';

export interface LightBulbIndividualFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LightBulbIndividualFillingIcon: React.FC<LightBulbIndividualFillingIconProps> = ({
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
      <g fill='currentColor'  opacity='.9'>
        <path d='M13.516 21.074c.275 0 .5.224.5.5v.867c0 .275-.225.5-.5.5h-3.032a.5.5 0 0 1-.5-.5v-.867a.5.5 0 0 1 .5-.5zM14.588 18.03c.275.001.5.225.5.5v.868a.5.5 0 0 1-.5.5H9.412a.5.5 0 0 1-.5-.5v-.867c0-.276.224-.5.5-.5z' />
        <path
          fillRule='evenodd'
          d='M6.787 3.363a7.367 7.367 0 0 1 10.426 0 7.377 7.377 0 0 1 0 10.423l-1.229 1.229a1 1 0 0 0-.254.428l-.312 1.068a.4.4 0 0 1-.383.289h-6.07a.4.4 0 0 1-.383-.289l-.313-1.068a1 1 0 0 0-.253-.426l-1.229-1.23a7.377 7.377 0 0 1 0-10.424m2.66.824a.47.47 0 0 0-.678-.147 6.16 6.16 0 0 0-1.744 2 6.1 6.1 0 0 0-.724 2.43.47.47 0 0 0 .478.5h.5c.276 0 .498-.225.528-.5a4.59 4.59 0 0 1 1.757-3.147c.218-.17.292-.476.147-.71z'
          clipRule='evenodd'
        />
      </g>
    </svg>
  );
};
