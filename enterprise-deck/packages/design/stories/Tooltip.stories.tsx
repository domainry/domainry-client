import type { Meta, StoryObj } from '@storybook/react';
import { Tooltip, Button, ShortcutTooltipContent } from '../src/v2';

const meta: Meta<typeof Tooltip> = {
  title: 'v2/Tooltip',
  component: Tooltip,
  argTypes: {
    placement: {
      control: 'select',
      options: [
        'top',
        'top-start',
        'top-end',
        'bottom',
        'bottom-start',
        'bottom-end',
        'left',
        'left-start',
        'left-end',
        'right',
        'right-start',
        'right-end',
      ],
    },
  },
};

export default meta;
type Story = StoryObj<typeof Tooltip>;

export const Default: Story = {
  render: () => (
    <div className='flex items-center justify-center p-20'>
      <Tooltip content='Copy Difflens'>
        <Button variant='secondary'>Hover me</Button>
      </Tooltip>
    </div>
  ),
};

export const Placements: Story = {
  render: () => (
    <div className='flex flex-col gap-8 p-20'>
      <div className='flex items-center justify-center gap-4'>
        <Tooltip content='Top Start' placement='top-start'>
          <Button variant='secondary' size='sm'>
            Top Start
          </Button>
        </Tooltip>
        <Tooltip content='Top' placement='top'>
          <Button variant='secondary' size='sm'>
            Top
          </Button>
        </Tooltip>
        <Tooltip content='Top End' placement='top-end'>
          <Button variant='secondary' size='sm'>
            Top End
          </Button>
        </Tooltip>
      </div>
      <div className='flex items-center justify-between'>
        <div className='flex flex-col gap-4'>
          <Tooltip content='Left Start' placement='left-start'>
            <Button variant='secondary' size='sm'>
              Left Start
            </Button>
          </Tooltip>
          <Tooltip content='Left' placement='left'>
            <Button variant='secondary' size='sm'>
              Left
            </Button>
          </Tooltip>
          <Tooltip content='Left End' placement='left-end'>
            <Button variant='secondary' size='sm'>
              Left End
            </Button>
          </Tooltip>
        </div>
        <div className='flex flex-col gap-4'>
          <Tooltip content='Right Start' placement='right-start'>
            <Button variant='secondary' size='sm'>
              Right Start
            </Button>
          </Tooltip>
          <Tooltip content='Right' placement='right'>
            <Button variant='secondary' size='sm'>
              Right
            </Button>
          </Tooltip>
          <Tooltip content='Right End' placement='right-end'>
            <Button variant='secondary' size='sm'>
              Right End
            </Button>
          </Tooltip>
        </div>
      </div>
      <div className='flex items-center justify-center gap-4'>
        <Tooltip content='Bottom Start' placement='bottom-start'>
          <Button variant='secondary' size='sm'>
            Bottom Start
          </Button>
        </Tooltip>
        <Tooltip content='Bottom' placement='bottom'>
          <Button variant='secondary' size='sm'>
            Bottom
          </Button>
        </Tooltip>
        <Tooltip content='Bottom End' placement='bottom-end'>
          <Button variant='secondary' size='sm'>
            Bottom End
          </Button>
        </Tooltip>
      </div>
    </div>
  ),
};

const CopyIcon = () => (
  <svg width='16' height='16' viewBox='0 0 16 16' fill='currentColor'>
    <path d='M4 4V2a1 1 0 011-1h9a1 1 0 011 1v9a1 1 0 01-1 1h-2v2a1 1 0 01-1 1H2a1 1 0 01-1-1V5a1 1 0 011-1h2zm2 0h5a1 1 0 011 1v5h2V2H5v2z' />
  </svg>
);

export const WithIconButton: Story = {
  render: () => (
    <div className='flex items-center justify-center gap-4 p-20'>
      <Tooltip content='Copy'>
        <button className='p-2 rounded hover:bg-black-clear-6-v2 text-black-clear-65-v2'>
          <CopyIcon />
        </button>
      </Tooltip>
      <Tooltip content='Copy Difflens' placement='bottom'>
        <button className='p-2 rounded hover:bg-black-clear-6-v2 text-black-clear-65-v2'>
          <CopyIcon />
        </button>
      </Tooltip>
      <Tooltip content='Copy to clipboard' placement='right'>
        <button className='p-2 rounded hover:bg-black-clear-6-v2 text-black-clear-65-v2'>
          <CopyIcon />
        </button>
      </Tooltip>
    </div>
  ),
};

export const LongContent: Story = {
  render: () => (
    <div className='flex items-center justify-center p-20'>
      <Tooltip content='This is a very long tooltip content that demonstrates the max-width constraint of 288px applied to the tooltip component'>
        <Button variant='secondary'>Hover for long content</Button>
      </Tooltip>
    </div>
  ),
};

export const Controlled: Story = {
  render: () => (
    <div className='flex items-center justify-center gap-4 p-20'>
      <Tooltip content='Always visible tooltip' isOpen>
        <Button variant='secondary'>Always Open</Button>
      </Tooltip>
    </div>
  ),
};

export const WithShortcut: Story = {
  render: () => (
    <div className='flex flex-col items-center justify-center gap-16 p-20'>
      <div className='flex items-center gap-40'>
        <Tooltip
          content={<ShortcutTooltipContent label='Collapse detail' shortcut='⌘ + ⇧ + B' />}
          placement='bottom-end'
          isOpen
        >
          <Button variant='secondary'>Bottom End</Button>
        </Tooltip>
        <Tooltip content='Fullscreen' placement='bottom-end' isOpen>
          <Button variant='secondary'>Bottom End Plain</Button>
        </Tooltip>
      </div>
      <Tooltip
        content={<ShortcutTooltipContent label='Delete' shortcut='⌘ + ⌫' />}
        placement='top'
        isOpen
      >
        <Button variant='secondary'>Top</Button>
      </Tooltip>
      <div className='fixed right-2 top-2'>
        <Tooltip content='Fullscreen' placement='bottom-end' isOpen>
          <Button variant='secondary'>Edge</Button>
        </Tooltip>
      </div>
    </div>
  ),
};
