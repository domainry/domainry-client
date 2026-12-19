import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { IconButton } from '../src/v2';
import { EarthIcon, SetUpIcon } from '../src/icons';

const sizeOptions = [20, 24, 28, 32, 36, 40, 48] as const;

const iconSizeByButtonSize: Record<(typeof sizeOptions)[number], number> = {
  20: 14,
  24: 14,
  28: 16,
  32: 16,
  36: 16,
  40: 16,
  48: 20,
};

const meta: Meta<typeof IconButton> = {
  title: 'v2/IconButton',
  component: IconButton,
  argTypes: {
    size: { control: 'select', options: sizeOptions },
    isSelected: { control: 'boolean' },
    isDisabled: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof IconButton>;

export const Default: Story = {
  args: { icon: <EarthIcon />, size: 32, 'aria-label': 'Earth' },
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex items-start gap-4'>
      {sizeOptions.map(buttonSize => (
        <div key={buttonSize} className='flex min-w-[92px] flex-col items-center gap-2'>
          <div className='flex h-12 items-center justify-center'>
            <IconButton
              icon={<EarthIcon />}
              size={buttonSize}
              aria-label={`${buttonSize}px icon button`}
            />
          </div>
          <div className='flex flex-col items-center gap-0.5 whitespace-nowrap text-xs leading-4 tabular-nums'>
            <span className='text-black-clear-85-v2'>
              Button {buttonSize} × {buttonSize} px
            </span>
            <span className='text-black-clear-45-v2'>
              Icon {iconSizeByButtonSize[buttonSize]} × {iconSizeByButtonSize[buttonSize]} px
            </span>
          </div>
        </div>
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const buttonSize of sizeOptions) {
      const button = canvas.getByRole('button', { name: `${buttonSize}px icon button` });
      const icon = button.querySelector('svg');
      await expect(button.getBoundingClientRect().height).toBe(buttonSize);
      await expect(button.getBoundingClientRect().width).toBe(buttonSize);
      await expect(icon?.getBoundingClientRect().height).toBe(iconSizeByButtonSize[buttonSize]);
      await expect(icon?.getBoundingClientRect().width).toBe(iconSizeByButtonSize[buttonSize]);
    }
  },
};

export const Selected: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <IconButton icon={<EarthIcon />} size='md' />
      <IconButton icon={<EarthIcon />} size='md' isSelected />
    </div>
  ),
};

export const Interactive: Story = {
  render: function Render() {
    const [selected, setSelected] = useState(false);
    return (
      <div className='flex items-center gap-4'>
        <IconButton
          icon={<SetUpIcon />}
          size='md'
          isSelected={selected}
          onPress={() => setSelected(!selected)}
        />
        <span className='text-sm text-black-clear-65-v2'>Click to toggle selection</span>
      </div>
    );
  },
};

export const WithTooltip: Story = {
  render: () => (
    <div className='flex items-center gap-8'>
      <IconButton icon={<EarthIcon />} size='md' tooltip='Top' placement='top' />
      <IconButton icon={<EarthIcon />} size='md' tooltip='Bottom' placement='bottom' />
      <IconButton icon={<EarthIcon />} size='md' tooltip='Left' placement='left' />
      <IconButton icon={<EarthIcon />} size='md' tooltip='Right' placement='right' />
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <IconButton icon={<EarthIcon />} size='md' />
      <IconButton icon={<EarthIcon />} size='md' isDisabled />
    </div>
  ),
};
