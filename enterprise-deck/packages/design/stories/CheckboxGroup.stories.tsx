import type { Meta, StoryObj } from '@storybook/react';
import { Checkbox, CheckboxGroup } from '../src/v2';

const meta: Meta<typeof CheckboxGroup> = {
  title: 'v2/CheckboxGroup',
  component: CheckboxGroup,
  argTypes: {
    orientation: { control: 'radio', options: ['vertical', 'horizontal'] },
    isDisabled: { control: 'boolean' },
    isInvalid: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof CheckboxGroup>;

export const Default: Story = {
  args: {
    label: 'Select cities',
    defaultValue: ['buenos-aires', 'london'],
    children: (
      <>
        <Checkbox value='buenos-aires'>Buenos Aires</Checkbox>
        <Checkbox value='sydney'>Sydney</Checkbox>
        <Checkbox value='san-francisco'>San Francisco</Checkbox>
        <Checkbox value='london'>London</Checkbox>
        <Checkbox value='tokyo'>Tokyo</Checkbox>
      </>
    ),
  },
};

export const Horizontal: Story = {
  args: {
    label: 'Select cities',
    orientation: 'horizontal',
    children: (
      <>
        <Checkbox value='buenos-aires'>Buenos Aires</Checkbox>
        <Checkbox value='sydney'>Sydney</Checkbox>
        <Checkbox value='san-francisco'>San Francisco</Checkbox>
      </>
    ),
  },
};
