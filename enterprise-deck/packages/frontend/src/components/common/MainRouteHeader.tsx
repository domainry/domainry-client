import type { ReactNode } from 'react';

interface MainRouteHeaderProps {
  title: ReactNode;
  description: ReactNode;
}

export function MainRouteHeader({ title, description }: MainRouteHeaderProps) {
  return (
    <div className='flex shrink-0 flex-col gap-1 border-b border-border-clear-6-4-v2 pb-3'>
      <h1 className='text-lg font-semibold text-black-clear-85-v2'>{title}</h1>
      <p className='text-xs text-black-clear-45-v2'>{description}</p>
    </div>
  );
}
