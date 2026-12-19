import type { Meta, StoryObj } from '@storybook/react';
import { Popover, PopoverTrigger, PopoverContent, Button } from '../src/v2';

const meta: Meta<typeof Popover> = {
  title: 'v2/Popover',
  component: Popover,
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
type Story = StoryObj<typeof Popover>;

export const Default: Story = {
  render: () => (
    <div className='flex items-center justify-center p-20'>
      <Popover>
        <PopoverTrigger>
          <Button variant='secondary'>Click me</Button>
        </PopoverTrigger>
        <PopoverContent>Copy Difflens</PopoverContent>
      </Popover>
    </div>
  ),
};

export const Placements: Story = {
  render: () => (
    <div className='flex flex-col gap-8 p-20'>
      <div className='flex items-center justify-center gap-4'>
        <Popover placement='top-start'>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Top Start
            </Button>
          </PopoverTrigger>
          <PopoverContent>Top Start</PopoverContent>
        </Popover>
        <Popover placement='top'>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Top
            </Button>
          </PopoverTrigger>
          <PopoverContent>Top</PopoverContent>
        </Popover>
        <Popover placement='top-end'>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Top End
            </Button>
          </PopoverTrigger>
          <PopoverContent>Top End</PopoverContent>
        </Popover>
      </div>
      <div className='flex items-center justify-between'>
        <div className='flex flex-col gap-4'>
          <Popover placement='left-start'>
            <PopoverTrigger>
              <Button variant='secondary' size='sm'>
                Left Start
              </Button>
            </PopoverTrigger>
            <PopoverContent>Left Start</PopoverContent>
          </Popover>
          <Popover placement='left'>
            <PopoverTrigger>
              <Button variant='secondary' size='sm'>
                Left
              </Button>
            </PopoverTrigger>
            <PopoverContent>Left</PopoverContent>
          </Popover>
          <Popover placement='left-end'>
            <PopoverTrigger>
              <Button variant='secondary' size='sm'>
                Left End
              </Button>
            </PopoverTrigger>
            <PopoverContent>Left End</PopoverContent>
          </Popover>
        </div>
        <div className='flex flex-col gap-4'>
          <Popover placement='right-start'>
            <PopoverTrigger>
              <Button variant='secondary' size='sm'>
                Right Start
              </Button>
            </PopoverTrigger>
            <PopoverContent>Right Start</PopoverContent>
          </Popover>
          <Popover placement='right'>
            <PopoverTrigger>
              <Button variant='secondary' size='sm'>
                Right
              </Button>
            </PopoverTrigger>
            <PopoverContent>Right</PopoverContent>
          </Popover>
          <Popover placement='right-end'>
            <PopoverTrigger>
              <Button variant='secondary' size='sm'>
                Right End
              </Button>
            </PopoverTrigger>
            <PopoverContent>Right End</PopoverContent>
          </Popover>
        </div>
      </div>
      <div className='flex items-center justify-center gap-4'>
        <Popover placement='bottom-start'>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Bottom Start
            </Button>
          </PopoverTrigger>
          <PopoverContent>Bottom Start</PopoverContent>
        </Popover>
        <Popover placement='bottom'>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Bottom
            </Button>
          </PopoverTrigger>
          <PopoverContent>Bottom</PopoverContent>
        </Popover>
        <Popover placement='bottom-end'>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Bottom End
            </Button>
          </PopoverTrigger>
          <PopoverContent>Bottom End</PopoverContent>
        </Popover>
      </div>
    </div>
  ),
};

export const Controlled: Story = {
  render: () => (
    <div className='flex items-center justify-center gap-4 p-20'>
      <Popover isOpen>
        <PopoverTrigger>
          <Button variant='secondary'>Always Open</Button>
        </PopoverTrigger>
        <PopoverContent>Always visible popover</PopoverContent>
      </Popover>
    </div>
  ),
};

export const WithCssArrow: Story = {
  render: () => (
    <div className='flex flex-col gap-8 p-20'>
      <div className='flex items-center justify-center gap-8'>
        <Popover placement='bottom' showCssArrow isOpen>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Bottom Arrow
            </Button>
          </PopoverTrigger>
          <PopoverContent>Bottom with arrow</PopoverContent>
        </Popover>
        <Popover placement='top' showCssArrow isOpen>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Top Arrow
            </Button>
          </PopoverTrigger>
          <PopoverContent>Top with arrow</PopoverContent>
        </Popover>
      </div>
      <div className='flex items-center justify-center gap-8 mt-16'>
        <Popover placement='right' showCssArrow isOpen>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Right Arrow
            </Button>
          </PopoverTrigger>
          <PopoverContent>Right with arrow</PopoverContent>
        </Popover>
        <Popover placement='left' showCssArrow isOpen>
          <PopoverTrigger>
            <Button variant='secondary' size='sm'>
              Left Arrow
            </Button>
          </PopoverTrigger>
          <PopoverContent>Left with arrow</PopoverContent>
        </Popover>
      </div>
    </div>
  ),
};

export const WithCustomContent: Story = {
  render: () => (
    <div className='flex items-center justify-center p-20'>
      <Popover placement='bottom'>
        <PopoverTrigger>
          <Button variant='secondary'>User Menu</Button>
        </PopoverTrigger>
        <PopoverContent>
          <div className='flex flex-col gap-1 py-1'>
            <div className='px-2 py-1 hover:bg-black-clear-6-v2 rounded cursor-pointer'>
              Profile
            </div>
            <div className='px-2 py-1 hover:bg-black-clear-6-v2 rounded cursor-pointer'>
              Settings
            </div>
            <div className='px-2 py-1 hover:bg-black-clear-6-v2 rounded cursor-pointer'>Logout</div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  ),
};
