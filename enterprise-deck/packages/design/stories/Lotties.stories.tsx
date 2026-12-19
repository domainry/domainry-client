import type { Meta, StoryObj } from '@storybook/react';
import { LoadingLottie } from '../src/v2';

const meta: Meta<typeof LoadingLottie> = {
  title: 'Lotties/Loading',
  component: LoadingLottie,
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    theme: {
      control: 'radio',
      options: ['light', 'dark'],
      description: 'Theme variant',
    },
  },
};

export default meta;
type Story = StoryObj<typeof LoadingLottie>;

export const Dark: Story = {
  args: {
    theme: 'dark',
  },
  parameters: {
    backgrounds: { default: 'dark' },
  },
  render: args => (
    <div style={{ width: 48, height: 48 }}>
      <LoadingLottie {...args} />
    </div>
  ),
};

export const Light: Story = {
  args: {
    theme: 'light',
  },
  parameters: {
    backgrounds: { default: 'light' },
  },
  render: args => (
    <div style={{ width: 48, height: 48 }}>
      <LoadingLottie {...args} />
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
      <div>
        <div style={{ width: 16, height: 16 }}>
          <LoadingLottie theme='dark' />
        </div>
        <p style={{ fontSize: 12, textAlign: 'center', marginTop: 8 }}>16px</p>
      </div>
      <div>
        <div style={{ width: 24, height: 24 }}>
          <LoadingLottie theme='dark' />
        </div>
        <p style={{ fontSize: 12, textAlign: 'center', marginTop: 8 }}>24px</p>
      </div>
      <div>
        <div style={{ width: 32, height: 32 }}>
          <LoadingLottie theme='dark' />
        </div>
        <p style={{ fontSize: 12, textAlign: 'center', marginTop: 8 }}>32px</p>
      </div>
      <div>
        <div style={{ width: 48, height: 48 }}>
          <LoadingLottie theme='dark' />
        </div>
        <p style={{ fontSize: 12, textAlign: 'center', marginTop: 8 }}>48px</p>
      </div>
      <div>
        <div style={{ width: 64, height: 64 }}>
          <LoadingLottie theme='dark' />
        </div>
        <p style={{ fontSize: 12, textAlign: 'center', marginTop: 8 }}>64px</p>
      </div>
    </div>
  ),
};
