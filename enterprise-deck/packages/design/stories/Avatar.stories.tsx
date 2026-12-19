import type { Meta, StoryObj } from '@storybook/react';
import { Avatar } from '../src/v2';

const meta: Meta<typeof Avatar> = {
  title: 'Components/Avatar',
  component: Avatar,
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    name: {
      control: 'text',
      description: 'Name for generating initial',
    },
    src: {
      control: 'text',
      description: 'Image source URL',
    },
    color: {
      control: 'color',
      description: 'Background color',
    },
    size: {
      control: { type: 'range', min: 16, max: 64, step: 4 },
      description: 'Avatar size in pixels',
    },
    radius: {
      control: { type: 'range', min: 0, max: 32, step: 1 },
      description: 'Border radius in pixels',
    },
  },
};

export default meta;
type Story = StoryObj<typeof Avatar>;

export const Default: Story = {
  args: {
    name: 'John Doe',
    color: '#0cba8c',
    size: 32,
    radius: 2,
  },
};

export const WithImage: Story = {
  args: {
    name: 'Jane Smith',
    src: 'https://i.pravatar.cc/150?u=a042581f4e29026024d',
    size: 32,
    radius: 2,
  },
};

export const Colors: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <Avatar name='Alice' color='#0cba8c' />
      <Avatar name='Bob' color='#387bff' />
      <Avatar name='Charlie' color='#9353d3' />
      <Avatar name='Diana' color='#f79e42' />
      <Avatar name='Eve' color='#fe4747' />
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <Avatar name='Small' color='#0cba8c' size={20} />
      <Avatar name='Medium' color='#0cba8c' size={32} />
      <Avatar name='Large' color='#0cba8c' size={40} />
      <Avatar name='XLarge' color='#0cba8c' size={56} />
    </div>
  ),
};

export const Radius: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <Avatar name='R0' color='#387bff' radius={0} />
      <Avatar name='R2' color='#387bff' radius={2} />
      <Avatar name='R4' color='#387bff' radius={4} />
      <Avatar name='R8' color='#387bff' radius={8} />
      <Avatar name='Full' color='#387bff' radius={16} />
    </div>
  ),
};
