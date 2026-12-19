import type { Meta, StoryObj } from '@storybook/react';
import { Textarea } from '../src/v2';

const meta: Meta<typeof Textarea> = {
  title: 'v2/Textarea',
  component: Textarea,
  argTypes: {
    label: { control: 'text' },
    placeholder: { control: 'text' },
    description: { control: 'text' },
    isDisabled: { control: 'boolean' },
    isReadOnly: { control: 'boolean' },
    isRequired: { control: 'boolean' },
    isInvalid: { control: 'boolean' },
    errorMessage: { control: 'text' },
  },
};

export default meta;
type Story = StoryObj<typeof Textarea>;

export const Default: Story = {
  args: {
    placeholder: 'Enter your text here...',
  },
};

export const WithLabel: Story = {
  args: {
    label: 'Description',
    placeholder: 'Enter your text here...',
  },
};

export const Required: Story = {
  args: {
    label: 'Description',
    placeholder: 'Enter your text here...',
    isRequired: true,
  },
};

export const Disabled: Story = {
  args: {
    label: 'Description',
    placeholder: 'Enter your text here...',
    isDisabled: true,
  },
};

export const ReadOnly: Story = {
  args: {
    label: 'Description',
    value: 'This is read-only content that cannot be edited.',
    isReadOnly: true,
  },
};

export const Invalid: Story = {
  args: {
    label: 'Description',
    placeholder: 'Enter your text here...',
    isInvalid: true,
    errorMessage: 'This field is required',
  },
};

export const WithDescription: Story = {
  args: {
    label: 'Description',
    placeholder: 'Enter your text here...',
    description: 'Please provide a detailed description.',
  },
};

export const AllStates: Story = {
  render: () => (
    <div className='flex flex-col gap-6 max-w-md'>
      <Textarea label='Default' placeholder='Enter your text here...' />
      <Textarea label='Filled' defaultValue='This is some filled content in the textarea.' />
      <Textarea label='Disabled' placeholder='Disabled textarea' isDisabled />
      <Textarea
        label='Read Only'
        value='This is read-only content that cannot be edited.'
        isReadOnly
      />
      <Textarea
        label='Invalid'
        placeholder='Enter your text here...'
        isInvalid
        errorMessage='This field is required'
      />
      <Textarea
        label='With Description'
        placeholder='Enter your text here...'
        description='Please provide a detailed description.'
      />
    </div>
  ),
};
