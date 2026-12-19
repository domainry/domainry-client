import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { Input } from '../src/v2';
import { SearchIcon } from '../src/icons';

const sizeOptions = [20, 24, 28, 32, 36, 40] as const;

const meta: Meta<typeof Input> = {
  title: 'v2/Input',
  component: Input,
  argTypes: {
    label: { control: 'text' },
    placeholder: { control: 'text' },
    isRequired: { control: 'boolean' },
    isDisabled: { control: 'boolean' },
    isReadOnly: { control: 'boolean' },
    isInvalid: { control: 'boolean' },
    errorMessage: { control: 'text' },
    description: { control: 'text' },
    size: { control: 'select', options: sizeOptions },
  },
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {
  args: {
    placeholder: 'Please enter',
  },
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex flex-wrap items-end gap-4'>
      {sizeOptions.map(size => (
        <div key={size} className='w-40'>
          <Input size={size} aria-label={`${size}px input`} placeholder={`${size}px`} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const size of sizeOptions) {
      const input = canvas.getByRole('textbox', { name: `${size}px input` });
      const inputWrapper = input.parentElement?.parentElement;
      await expect(inputWrapper?.getBoundingClientRect().height).toBe(size);
      await expect(getComputedStyle(input).fontSize).toBe(size <= 24 ? '12px' : '14px');
      await expect(getComputedStyle(input).lineHeight).toBe(size <= 24 ? '18px' : '22px');
    }
  },
};

export const WithLabel: Story = {
  args: {
    label: 'Enter',
    placeholder: 'Please enter',
  },
};

export const Required: Story = {
  args: {
    label: 'Enter',
    placeholder: 'Please enter',
    isRequired: true,
  },
};

export const WithDescription: Story = {
  args: {
    label: 'Enter',
    placeholder: 'Please enter',
    description: 'Prompt text',
  },
};

export const Disabled: Story = {
  args: {
    label: 'Enter',
    placeholder: 'Please enter',
    isDisabled: true,
  },
};

export const ReadOnly: Story = {
  args: {
    label: 'Enter',
    defaultValue: 'content',
    isReadOnly: true,
  },
};

export const Invalid: Story = {
  args: {
    label: 'Enter',
    defaultValue: 'content',
    isInvalid: true,
    errorMessage: 'Error message text',
  },
};

export const WithStartContent: Story = {
  args: {
    label: 'Enter',
    placeholder: 'Please enter',
    startContent: <SearchIcon className='size-4 text-black-clear-25-v2' />,
  },
};

export const AllStates: Story = {
  render: () => (
    <div className='flex flex-col gap-6 max-w-md'>
      <Input label='Default' placeholder='Please enter' />
      <Input label='Required' placeholder='Please enter' isRequired />
      <Input label='With Value' defaultValue='content' />
      <Input label='Disabled' placeholder='Please enter' isDisabled />
      <Input label='Read Only' defaultValue='content' isReadOnly />
      <Input label='Invalid' defaultValue='content' isInvalid errorMessage='Error message text' />
      <Input label='With Description' placeholder='Please enter' description='Prompt text' />
      <Input
        label='With Start Icon'
        placeholder='Please enter'
        startContent={<SearchIcon className='size-4 text-black-clear-25-v2' />}
      />
    </div>
  ),
};
