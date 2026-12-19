import type { Meta, StoryObj } from '@storybook/react';
import { TextButton } from '../src/v2';

const GlobeIcon = () => (
  <svg
    width='1em'
    height='1em'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='2'
    strokeLinecap='round'
    strokeLinejoin='round'
  >
    <circle cx='12' cy='12' r='10' />
    <path d='M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' />
    <path d='M2 12h20' />
  </svg>
);

const ArrowIcon = () => (
  <svg
    width='1em'
    height='1em'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='2'
    strokeLinecap='round'
    strokeLinejoin='round'
  >
    <path d='m6 9 6 6 6-6' />
  </svg>
);

const meta: Meta<typeof TextButton> = {
  title: 'v2/TextButton',
  component: TextButton,
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    isDisabled: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof TextButton>;

export const Default: Story = {
  args: { size: 'md', children: 'Button' },
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex items-end gap-4'>
      <TextButton size='xs'>12px</TextButton>
      <TextButton size='sm'>13px</TextButton>
      <TextButton size='md'>14px</TextButton>
      <TextButton size='lg'>16px</TextButton>
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <TextButton size='md'>Normal</TextButton>
      <TextButton size='md' isDisabled>
        Disabled
      </TextButton>
    </div>
  ),
};

export const WithStartIcon: Story = {
  render: () => (
    <div className='flex items-end gap-4'>
      <TextButton size='xs' startContent={<GlobeIcon />}>
        Button
      </TextButton>
      <TextButton size='sm' startContent={<GlobeIcon />}>
        Button
      </TextButton>
      <TextButton size='md' startContent={<GlobeIcon />}>
        Button
      </TextButton>
      <TextButton size='lg' startContent={<GlobeIcon />}>
        Button
      </TextButton>
    </div>
  ),
};

export const WithEndIcon: Story = {
  render: () => (
    <div className='flex items-end gap-4'>
      <TextButton size='xs' endContent={<ArrowIcon />}>
        Button
      </TextButton>
      <TextButton size='sm' endContent={<ArrowIcon />}>
        Button
      </TextButton>
      <TextButton size='md' endContent={<ArrowIcon />}>
        Button
      </TextButton>
      <TextButton size='lg' endContent={<ArrowIcon />}>
        Button
      </TextButton>
    </div>
  ),
};

export const WithBothIcons: Story = {
  render: () => (
    <div className='flex items-end gap-4'>
      <TextButton size='md' startContent={<GlobeIcon />} endContent={<ArrowIcon />}>
        Button
      </TextButton>
    </div>
  ),
};
