import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { NumberInput } from '../src/v2';

const sizeOptions = [20, 24, 28, 32, 36, 40] as const;

const meta: Meta<typeof NumberInput> = {
  title: 'v2/NumberInput',
  component: NumberInput,
  argTypes: {
    label: { control: 'text' },
    placeholder: { control: 'text' },
    isRequired: { control: 'boolean' },
    isDisabled: { control: 'boolean' },
    isInvalid: { control: 'boolean' },
    errorMessage: { control: 'text' },
    description: { control: 'text' },
    minValue: { control: 'number' },
    maxValue: { control: 'number' },
    step: { control: 'number' },
    size: { control: 'select', options: sizeOptions },
  },
};

export default meta;
type Story = StoryObj<typeof NumberInput>;

export const Default: Story = {
  args: {
    label: 'Progress Controller',
    defaultValue: 1,
  },
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex flex-wrap items-end gap-4'>
      {sizeOptions.map(size => (
        <div key={size} className='w-40'>
          <NumberInput
            size={size}
            aria-label={`${size}px number input`}
            defaultValue={size}
          />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const size of sizeOptions) {
      const input = canvas.getByRole('textbox', { name: `${size}px number input` });
      const inputWrapper = input.parentElement?.parentElement;
      const computedStyle = getComputedStyle(input);
      await expect(inputWrapper?.getBoundingClientRect().height).toBe(size);
      await expect(computedStyle.fontSize).toBe(size <= 24 ? '12px' : '14px');
      await expect(computedStyle.lineHeight).toBe(size <= 24 ? '18px' : '22px');
    }
  },
};

export const WithPlaceholder: Story = {
  args: {
    label: 'Progress Controller',
    placeholder: 'Enter number',
  },
};

export const Required: Story = {
  args: {
    label: 'Progress Controller',
    defaultValue: 1,
    isRequired: true,
  },
};

export const WithDescription: Story = {
  args: {
    label: 'Progress Controller',
    defaultValue: 1,
    description: 'Prompt text',
  },
};

export const Disabled: Story = {
  args: {
    label: 'Progress Controller',
    defaultValue: 1,
    isDisabled: true,
  },
};

export const ReadOnly: Story = {
  args: {
    label: 'Progress Controller',
    defaultValue: 1,
    isReadOnly: true,
  },
};

export const Invalid: Story = {
  args: {
    label: 'Progress Controller',
    defaultValue: 4,
    isInvalid: true,
    errorMessage: 'Error message text',
  },
};

export const WithMinMax: Story = {
  args: {
    label: 'Progress Controller',
    defaultValue: 50,
    minValue: 0,
    maxValue: 100,
    step: 10,
  },
};

export const AllStates: Story = {
  render: () => (
    <div className='flex flex-col gap-6 max-w-md'>
      <NumberInput label='Default' defaultValue={1} />
      <NumberInput label='Required' defaultValue={1} isRequired />
      <NumberInput label='With Value' defaultValue={200} />
      <NumberInput label='Disabled' defaultValue={1} isDisabled />
      <NumberInput label='Read Only' defaultValue={1} isReadOnly />
      <NumberInput label='Invalid' defaultValue={4} isInvalid errorMessage='Error message text' />
      <NumberInput label='With Description' defaultValue={1} description='Prompt text' />
      <NumberInput label='With Min/Max' defaultValue={50} minValue={0} maxValue={100} step={10} />
    </div>
  ),
};
