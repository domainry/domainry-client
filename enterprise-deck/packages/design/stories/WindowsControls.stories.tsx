import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { IconButton } from '../src/v2';
import { ClosureIcon, MinimizeIcon, NotSelectedIcon, ReduceIcon } from '../src/icons';

interface WindowsControlsPreviewProps {
  initiallyMaximized: boolean;
}

function WindowsControlsPreview({ initiallyMaximized }: WindowsControlsPreviewProps) {
  const [isMaximized, setIsMaximized] = useState(initiallyMaximized);
  const controlButtonClassName =
    '!size-8 rounded-[8px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2';

  return (
    <div className='flex min-h-[240px] items-start justify-center bg-background-deck-nav-background-v2 p-8'>
      <div className='w-full max-w-[720px] overflow-hidden rounded-xl border border-border-clear-10-6-v2 bg-background-deck-background-v2 shadow-lg'>
        <div className='flex h-12 items-center border-b border-black-clear-4-v2 px-2'>
          <span className='pl-2 text-sm font-medium text-black-clear-65-v2'>Verdent</span>
          <div className='flex-1' />
          <div className='flex h-8 flex-none items-center gap-1'>
            <IconButton
              icon={<ReduceIcon size={16} />}
              size='md'
              className={controlButtonClassName}
              title='Minimize'
              aria-label='Minimize'
            />
            <IconButton
              icon={
                isMaximized ? <MinimizeIcon size={16} /> : <NotSelectedIcon size={16} />
              }
              onPress={() => setIsMaximized(value => !value)}
              size='md'
              className={controlButtonClassName}
              title={isMaximized ? 'Restore' : 'Maximize'}
              aria-label={isMaximized ? 'Restore' : 'Maximize'}
            />
            <IconButton
              icon={<ClosureIcon size={16} />}
              size='md'
              className={controlButtonClassName}
              title='Close'
              aria-label='Close'
            />
          </div>
        </div>
        <div className='flex h-32 items-center justify-center text-sm text-black-clear-45-v2'>
          {isMaximized
            ? 'Maximized — click the restore icon to preview the normal state'
            : 'Normal — click the maximize icon to preview the maximized state'}
        </div>
      </div>
    </div>
  );
}

const meta = {
  title: 'Patterns/WindowsControls',
  component: WindowsControlsPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    initiallyMaximized: { control: 'boolean' },
  },
} satisfies Meta<typeof WindowsControlsPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Maximized: Story = {
  args: { initiallyMaximized: true },
};

export const Normal: Story = {
  args: { initiallyMaximized: false },
};
