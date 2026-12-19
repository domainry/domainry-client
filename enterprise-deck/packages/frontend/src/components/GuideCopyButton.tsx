import { Button } from '@verdent/design';
import { CopyIcon } from '@verdent/design/icons';

interface GuideCopyButtonProps {
  onPress: () => void;
  copied?: boolean;
  className?: string;
}

export function GuideCopyButton({ onPress, copied = false, className = '' }: GuideCopyButtonProps) {
  return (
    <Button
      size='sm'
      variant='light'
      disableRipple
      aria-label={copied ? 'Copied' : 'Copy'}
      className={`min-w-0 h-5 px-1.5 ${copied ? 'w-auto' : 'w-5 p-0'} ${className}`}
      onPress={onPress}
    >
      {copied ? (
        <span className='text-[11px] font-medium leading-none text-black-clear-65-v2'>Copied</span>
      ) : (
        <CopyIcon
          size={16}
          className='text-black-clear-45-v2 opacity-70'
          aria-hidden='true'
        />
      )}
    </Button>
  );
}
