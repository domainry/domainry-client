import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { Select, SelectItem } from '../src/v2';

const sizeOptions = [20, 24, 28, 32, 36, 40] as const;

const meta: Meta<typeof Select> = {
  title: 'v2/Select',
  component: Select,
  argTypes: {
    label: { control: 'text' },
    placeholder: { control: 'text' },
    isRequired: { control: 'boolean' },
    isDisabled: { control: 'boolean' },
    isInvalid: { control: 'boolean' },
    errorMessage: { control: 'text' },
    description: { control: 'text' },
    size: { control: 'select', options: sizeOptions },
  },
};

export default meta;
type Story = StoryObj<typeof Select>;

const items = [
  { key: '1', label: 'List 01' },
  { key: '2', label: 'List 02' },
  { key: '3', label: 'List 03' },
];

export const Default: Story = {
  args: {
    placeholder: 'Please select',
    children: items.map(item => <SelectItem key={item.key}>{item.label}</SelectItem>),
  },
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex flex-wrap items-end gap-4'>
      {sizeOptions.map(size => (
        <div key={size} className='w-40'>
          <Select size={size} aria-label={`${size}px select`} defaultSelectedKeys={['1']}>
            {items.map(item => (
              <SelectItem key={item.key}>{item.label}</SelectItem>
            ))}
          </Select>
        </div>
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const size of sizeOptions) {
      const trigger = canvas.getByRole('button', { name: `${size}px select` });
      const value = trigger.querySelector('[data-slot="value"]');
      await expect(trigger.getBoundingClientRect().height).toBe(size);
      await expect(value ? getComputedStyle(value).fontSize : undefined).toBe(
        size <= 24 ? '12px' : '14px',
      );
      await expect(value ? getComputedStyle(value).lineHeight : undefined).toBe(
        size <= 24 ? '18px' : '22px',
      );
    }
  },
};

export const WithLabel: Story = {
  args: {
    label: 'Select',
    placeholder: 'Please select',
    children: items.map(item => <SelectItem key={item.key}>{item.label}</SelectItem>),
  },
};

export const Required: Story = {
  args: {
    label: 'Select',
    placeholder: 'Please select',
    isRequired: true,
    children: items.map(item => <SelectItem key={item.key}>{item.label}</SelectItem>),
  },
};

export const WithDescription: Story = {
  args: {
    label: 'Select',
    placeholder: 'Please select',
    description: 'Prompt text',
    children: items.map(item => <SelectItem key={item.key}>{item.label}</SelectItem>),
  },
};

export const Disabled: Story = {
  args: {
    label: 'Select',
    placeholder: 'Please select',
    isDisabled: true,
    children: items.map(item => <SelectItem key={item.key}>{item.label}</SelectItem>),
  },
};

export const WithDefaultValue: Story = {
  args: {
    label: 'Select',
    defaultSelectedKeys: ['3'],
    children: items.map(item => <SelectItem key={item.key}>{item.label}</SelectItem>),
  },
};

export const Invalid: Story = {
  args: {
    label: 'Select',
    placeholder: 'Please select',
    isInvalid: true,
    errorMessage: 'Error message text',
    children: items.map(item => <SelectItem key={item.key}>{item.label}</SelectItem>),
  },
};

export const AllStates: Story = {
  render: () => (
    <div className='flex flex-col gap-6 max-w-md'>
      <Select label='Default' placeholder='Please select'>
        {items.map(item => (
          <SelectItem key={item.key}>{item.label}</SelectItem>
        ))}
      </Select>
      <Select label='Required' placeholder='Please select' isRequired>
        {items.map(item => (
          <SelectItem key={item.key}>{item.label}</SelectItem>
        ))}
      </Select>
      <Select label='With Value' defaultSelectedKeys={['3']}>
        {items.map(item => (
          <SelectItem key={item.key}>{item.label}</SelectItem>
        ))}
      </Select>
      <Select label='Disabled' placeholder='Please select' isDisabled>
        {items.map(item => (
          <SelectItem key={item.key}>{item.label}</SelectItem>
        ))}
      </Select>
      <Select
        label='Invalid'
        placeholder='Please select'
        isInvalid
        errorMessage='Error message text'
      >
        {items.map(item => (
          <SelectItem key={item.key}>{item.label}</SelectItem>
        ))}
      </Select>
      <Select label='With Description' placeholder='Please select' description='Prompt text'>
        {items.map(item => (
          <SelectItem key={item.key}>{item.label}</SelectItem>
        ))}
      </Select>
    </div>
  ),
};
