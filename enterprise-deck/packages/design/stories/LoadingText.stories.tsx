import type { Meta, StoryObj } from '@storybook/react';
import { LoadingText } from '../src/v2';

const meta: Meta<typeof LoadingText> = {
  title: 'v2/LoadingText',
  component: LoadingText,
  argTypes: {
    duration: { control: { type: 'number', min: 0.5, max: 3, step: 0.1 } },
    delay: { control: { type: 'number', min: 0.1, max: 1, step: 0.05 } },
  },
};

export default meta;
type Story = StoryObj<typeof LoadingText>;

export const Default: Story = {
  args: {},
};

export const CustomText: Story = {
  args: {
    children: 'Generating',
  },
};

export const Processing: Story = {
  args: {
    children: 'Processing',
  },
};

export const Saving: Story = {
  args: {
    children: 'Saving',
  },
};

export const CustomAnimation: Story = {
  args: {
    children: 'Loading',
    duration: 2,
    delay: 0.3,
  },
};

export const WithStyles: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <LoadingText className='text-sm text-gray-500'>Loading</LoadingText>
      <LoadingText className='text-base text-blue-600'>Processing</LoadingText>
      <LoadingText className='text-lg font-semibold text-green-600'>Generating</LoadingText>
    </div>
  ),
};

export const InSentence: Story = {
  render: () => (
    <div className='text-sm text-gray-700'>
      Please wait while we <LoadingText className='text-blue-600'>process your request</LoadingText>
    </div>
  ),
};

export const MultipleInstances: Story = {
  render: () => (
    <div className='flex flex-col gap-3'>
      <div className='text-sm'>
        <LoadingText>Loading data</LoadingText>
      </div>
      <div className='text-sm'>
        <LoadingText>Generating report</LoadingText>
      </div>
      <div className='text-sm'>
        <LoadingText>Processing results</LoadingText>
      </div>
    </div>
  ),
};

export const DifferentSpeeds: Story = {
  render: () => (
    <div className='flex flex-col gap-3'>
      <LoadingText duration={0.8} delay={0.15}>
        Fast
      </LoadingText>
      <LoadingText duration={1.2} delay={0.2}>
        Normal
      </LoadingText>
      <LoadingText duration={2} delay={0.4}>
        Slow
      </LoadingText>
    </div>
  ),
};
