import type { Meta, StoryObj } from '@storybook/react';
import { Radio, RadioGroup } from '../src/v2';

const meta: Meta<typeof RadioGroup> = {
  title: 'v2/RadioGroup',
  component: RadioGroup,
  argTypes: {
    orientation: { control: 'radio', options: ['vertical', 'horizontal'] },
    isDisabled: { control: 'boolean' },
    isInvalid: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof RadioGroup>;

export const Default: Story = {
  args: {
    label: 'Select your favorite city',
    children: (
      <>
        <Radio value='buenos-aires'>Buenos Aires</Radio>
        <Radio value='sydney'>Sydney</Radio>
        <Radio value='san-francisco'>San Francisco</Radio>
        <Radio value='london'>London</Radio>
        <Radio value='tokyo'>Tokyo</Radio>
      </>
    ),
  },
};

export const Horizontal: Story = {
  args: {
    label: 'Select your favorite city',
    orientation: 'horizontal',
    children: (
      <>
        <Radio value='buenos-aires'>Buenos Aires</Radio>
        <Radio value='sydney'>Sydney</Radio>
        <Radio value='san-francisco'>San Francisco</Radio>
      </>
    ),
  },
};

export const WithError: Story = {
  args: {
    label: 'Select your favorite city',
    isInvalid: true,
    errorMessage: 'Please select a city',
    children: (
      <>
        <Radio value='buenos-aires'>Buenos Aires</Radio>
        <Radio value='sydney'>Sydney</Radio>
        <Radio value='san-francisco'>San Francisco</Radio>
      </>
    ),
  },
};
