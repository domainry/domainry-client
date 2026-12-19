import { Button } from '@verdent/design/v2';
import type { CSSProperties } from 'react';

interface GuideOpenButtonProps {
  label: React.ReactNode;
  onPress: () => void;
  color?: string;
  className?: string;
  isDisabled?: boolean;
}

export function GuideOpenButton({
  label,
  onPress,
  color = '#1CABEC',
  className = '',
  isDisabled = false,
}: GuideOpenButtonProps) {
  return (
    <Button
      size='sm'
      variant='brand'
      style={{ '--guide-open-button-color': color } as CSSProperties}
      className={`w-fit !bg-[var(--guide-open-button-color)] hover:!bg-[var(--guide-open-button-color)] active:!bg-[var(--guide-open-button-color)] ${className}`}
      onPress={onPress}
      isDisabled={isDisabled}
    >
      <span>{label}</span>
      <svg
        width='16'
        height='16'
        viewBox='0 0 16 16'
        fill='none'
        xmlns='http://www.w3.org/2000/svg'
        aria-hidden='true'
        className='size-4 text-current'
      >
        <path
          d='M4 12L12 4M6 4H12V10'
          stroke='currentColor'
          strokeWidth='1.5'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </svg>
    </Button>
  );
}
