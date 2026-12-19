import type { Meta, StoryObj } from '@storybook/react';
import { Switch } from '../src/v2';

const meta: Meta<typeof Switch> = {
  title: 'v2/Switch',
  component: Switch,
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg', 'xl'] },
    isSelected: { control: 'boolean' },
    isDisabled: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof Switch>;

export const Default: Story = {
  args: { size: 'md' },
};

export const Selected: Story = {
  args: { size: 'md', isSelected: true },
};

export const Disabled: Story = {
  args: { size: 'md', isDisabled: true },
};

export const SelectedDisabled: Story = {
  args: { size: 'md', isSelected: true, isDisabled: true },
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <Switch size='xs' />
      <Switch size='sm' />
      <Switch size='md' />
      <Switch size='lg' />
      <Switch size='xl' />
    </div>
  ),
};

export const AllSizesSelected: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <Switch size='xs' isSelected />
      <Switch size='sm' isSelected />
      <Switch size='md' isSelected />
      <Switch size='lg' isSelected />
      <Switch size='xl' isSelected />
    </div>
  ),
};

export const AllStates: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Off:</span>
        <Switch size='xs' />
        <Switch size='sm' />
        <Switch size='md' />
        <Switch size='lg' />
        <Switch size='xl' />
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>On:</span>
        <Switch size='xs' isSelected />
        <Switch size='sm' isSelected />
        <Switch size='md' isSelected />
        <Switch size='lg' isSelected />
        <Switch size='xl' isSelected />
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Off + Disabled:</span>
        <Switch size='xs' isDisabled />
        <Switch size='sm' isDisabled />
        <Switch size='md' isDisabled />
        <Switch size='lg' isDisabled />
        <Switch size='xl' isDisabled />
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>On + Disabled:</span>
        <Switch size='xs' isSelected isDisabled />
        <Switch size='sm' isSelected isDisabled />
        <Switch size='md' isSelected isDisabled />
        <Switch size='lg' isSelected isDisabled />
        <Switch size='xl' isSelected isDisabled />
      </div>
    </div>
  ),
};
