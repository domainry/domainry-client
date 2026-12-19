import type { Meta, StoryObj } from '@storybook/react';
import { ShinyText } from '../src/v2';

const meta: Meta<typeof ShinyText> = {
  title: 'Components/ShinyText',
  component: ShinyText,
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    animated: {
      control: 'boolean',
      description: 'Enable shine animation',
    },
    duration: {
      control: { type: 'range', min: 0.5, max: 5, step: 0.5 },
      description: 'Animation duration in seconds',
    },
    glowColor: {
      control: 'color',
      description: 'Glow color',
    },
  },
};

export default meta;
type Story = StoryObj<typeof ShinyText>;

export const Default: Story = {
  args: {
    children: 'Shiny Text Effect',
    animated: true,
    duration: 2,
  },
  render: args => (
    <div style={{ fontSize: 24, fontWeight: 600 }}>
      <ShinyText {...args} />
    </div>
  ),
};

export const Static: Story = {
  args: {
    children: 'Static Text (No Animation)',
    animated: false,
  },
  render: args => (
    <div style={{ fontSize: 24, fontWeight: 600 }}>
      <ShinyText {...args} />
    </div>
  ),
};

export const CustomGlowColor: Story = {
  args: {
    children: 'Custom Glow Color',
    animated: true,
    duration: 2,
    glowColor: '#00ff88',
  },
  render: args => (
    <div style={{ fontSize: 24, fontWeight: 600, color: '#666' }}>
      <ShinyText {...args} />
    </div>
  ),
};

export const WithTextColor: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ fontSize: 20, fontWeight: 600, color: '#666' }}>
        <ShinyText glowColor='#fff'>Gray text with white glow</ShinyText>
      </div>
      <div style={{ fontSize: 20, fontWeight: 600, color: '#0066cc' }}>
        <ShinyText glowColor='#00ccff'>Blue text with cyan glow</ShinyText>
      </div>
      <div style={{ fontSize: 20, fontWeight: 600, color: '#cc0066' }}>
        <ShinyText glowColor='#ff66cc'>Pink text with light pink glow</ShinyText>
      </div>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
      <div style={{ fontSize: 12 }}>
        <ShinyText>Small Text (12px)</ShinyText>
      </div>
      <div style={{ fontSize: 16 }}>
        <ShinyText>Normal Text (16px)</ShinyText>
      </div>
      <div style={{ fontSize: 24, fontWeight: 600 }}>
        <ShinyText>Large Text (24px)</ShinyText>
      </div>
      <div style={{ fontSize: 32, fontWeight: 700 }}>
        <ShinyText>Extra Large (32px)</ShinyText>
      </div>
    </div>
  ),
};
