import type { Meta, StoryObj } from '@storybook/react';
import { Checkbox } from '../src/v2';

const meta: Meta<typeof Checkbox> = {
  title: 'v2/Checkbox',
  component: Checkbox,
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    isSelected: { control: 'boolean' },
    isDisabled: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof Checkbox>;

export const Default: Story = {
  args: { size: 'md', children: 'Checkbox' },
};

export const Selected: Story = {
  args: { size: 'md', isSelected: true, children: 'Selected' },
};

export const Disabled: Story = {
  args: { size: 'md', isDisabled: true, children: 'Disabled' },
};

export const SelectedDisabled: Story = {
  args: { size: 'md', isSelected: true, isDisabled: true, children: 'Selected Disabled' },
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <Checkbox size='xs'>xs (12px)</Checkbox>
      <Checkbox size='sm'>sm (13px)</Checkbox>
      <Checkbox size='md'>md (14px)</Checkbox>
      <Checkbox size='lg'>lg (16px)</Checkbox>
    </div>
  ),
};

export const AllSizesSelected: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <Checkbox size='xs' isSelected>
        xs
      </Checkbox>
      <Checkbox size='sm' isSelected>
        sm
      </Checkbox>
      <Checkbox size='md' isSelected>
        md
      </Checkbox>
      <Checkbox size='lg' isSelected>
        lg
      </Checkbox>
    </div>
  ),
};

export const AllStates: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Unchecked:</span>
        <Checkbox size='xs' />
        <Checkbox size='sm' />
        <Checkbox size='md' />
        <Checkbox size='lg' />
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Checked:</span>
        <Checkbox size='xs' isSelected />
        <Checkbox size='sm' isSelected />
        <Checkbox size='md' isSelected />
        <Checkbox size='lg' isSelected />
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Indeterminate:</span>
        <Checkbox size='xs' isIndeterminate />
        <Checkbox size='sm' isIndeterminate />
        <Checkbox size='md' isIndeterminate />
        <Checkbox size='lg' isIndeterminate />
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Unchecked + Disabled:</span>
        <Checkbox size='xs' isDisabled />
        <Checkbox size='sm' isDisabled />
        <Checkbox size='md' isDisabled />
        <Checkbox size='lg' isDisabled />
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Checked + Disabled:</span>
        <Checkbox size='xs' isSelected isDisabled />
        <Checkbox size='sm' isSelected isDisabled />
        <Checkbox size='md' isSelected isDisabled />
        <Checkbox size='lg' isSelected isDisabled />
      </div>
    </div>
  ),
};

export const WithLabel: Story = {
  render: () => (
    <div className='flex flex-col gap-2'>
      <Checkbox size='sm'>Remember me (13px)</Checkbox>
      <Checkbox size='md'>Remember me (14px)</Checkbox>
      <Checkbox size='lg'>I agree to the terms and conditions (16px)</Checkbox>
    </div>
  ),
};
