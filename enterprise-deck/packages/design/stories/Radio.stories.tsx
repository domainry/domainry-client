import type { Meta, StoryObj } from '@storybook/react';
import { Radio, RadioGroup } from '../src/v2';

const meta: Meta<typeof Radio> = {
  title: 'v2/Radio',
  component: Radio,
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    isDisabled: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof Radio>;

export const Default: Story = {
  args: { size: 'md', children: 'Radio', value: 'radio' },
  decorators: [
    Story => (
      <RadioGroup>
        <Story />
      </RadioGroup>
    ),
  ],
};

export const Selected: Story = {
  args: { size: 'md', children: 'Selected', value: 'selected' },
  render: args => (
    <RadioGroup defaultValue='selected'>
      <Radio {...args} />
    </RadioGroup>
  ),
};

export const Disabled: Story = {
  args: { size: 'md', isDisabled: true, children: 'Disabled', value: 'disabled' },
  decorators: [
    Story => (
      <RadioGroup>
        <Story />
      </RadioGroup>
    ),
  ],
};

export const SelectedDisabled: Story = {
  args: { size: 'md', isDisabled: true, children: 'Selected Disabled', value: 'selected-disabled' },
  render: args => (
    <RadioGroup defaultValue='selected-disabled'>
      <Radio {...args} />
    </RadioGroup>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <RadioGroup className='flex flex-row items-center gap-4' orientation='horizontal'>
      <Radio size='xs' value='xs'>
        xs (12px)
      </Radio>
      <Radio size='sm' value='sm'>
        sm (13px)
      </Radio>
      <Radio size='md' value='md'>
        md (14px)
      </Radio>
      <Radio size='lg' value='lg'>
        lg (16px)
      </Radio>
    </RadioGroup>
  ),
};

export const AllStates: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Unchecked:</span>
        <RadioGroup orientation='horizontal' className='gap-4'>
          <Radio size='xs' value='u-xs' />
          <Radio size='sm' value='u-sm' />
          <Radio size='md' value='u-md' />
          <Radio size='lg' value='u-lg' />
        </RadioGroup>
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Checked:</span>
        <RadioGroup defaultValue='c-xs'>
          <Radio size='xs' value='c-xs' />
        </RadioGroup>
        <RadioGroup defaultValue='c-sm'>
          <Radio size='sm' value='c-sm' />
        </RadioGroup>
        <RadioGroup defaultValue='c-md'>
          <Radio size='md' value='c-md' />
        </RadioGroup>
        <RadioGroup defaultValue='c-lg'>
          <Radio size='lg' value='c-lg' />
        </RadioGroup>
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Disabled:</span>
        <RadioGroup orientation='horizontal' isDisabled className='gap-4'>
          <Radio size='xs' value='d-xs' />
          <Radio size='sm' value='d-sm' />
          <Radio size='md' value='d-md' />
          <Radio size='lg' value='d-lg' />
        </RadioGroup>
      </div>
      <div className='flex items-center gap-4'>
        <span className='w-32 text-sm'>Disabled Selected:</span>
        <RadioGroup defaultValue='ds-xs' isDisabled>
          <Radio size='xs' value='ds-xs' />
        </RadioGroup>
        <RadioGroup defaultValue='ds-sm' isDisabled>
          <Radio size='sm' value='ds-sm' />
        </RadioGroup>
        <RadioGroup defaultValue='ds-md' isDisabled>
          <Radio size='md' value='ds-md' />
        </RadioGroup>
        <RadioGroup defaultValue='ds-lg' isDisabled>
          <Radio size='lg' value='ds-lg' />
        </RadioGroup>
      </div>
    </div>
  ),
};
