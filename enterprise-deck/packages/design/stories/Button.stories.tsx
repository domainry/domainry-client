import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { EarthIcon } from '../src/icons';
import { Button } from '../src/v2';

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
const variantOptions = ['brand', 'primary', 'secondary', 'outline', 'danger', 'ghost'];

const meta: Meta<typeof Button> = {
  title: 'v2/Button',
  component: Button,
  tags: ['ai-generated'],
  argTypes: {
    variant: { control: 'select', options: variantOptions },
    size: { control: 'select', options: sizeOptions },
    isDisabled: { control: 'boolean' },
    isLoading: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Brand: Story = {
  args: { variant: 'brand', size: 'md', children: 'Button' },
};

export const Primary: Story = {
  args: { variant: 'primary', size: 'md', children: 'Button' },
};

export const Secondary: Story = {
  args: { variant: 'secondary', size: 'md', children: 'Button' },
};

export const Outline: Story = {
  args: { variant: 'outline', size: 32, children: 'Button' },
};

export const Danger: Story = {
  args: { variant: 'danger', size: 32, children: 'Remove' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Remove' });
    const style = getComputedStyle(button);
    await expect(style.backgroundColor).toBe('rgb(254, 71, 71)');
    await expect(style.color).toBe('rgb(255, 255, 255)');
  },
};

export const Ghost: Story = {
  args: { variant: 'ghost', size: 32, children: 'Button' },
};

export const AllVariants: Story = {
  render: () => (
    <div className='flex flex-wrap items-center gap-3'>
      <Button variant='brand'>Brand</Button>
      <Button variant='primary'>Primary</Button>
      <Button variant='secondary'>Secondary</Button>
      <Button variant='outline'>Outline</Button>
      <Button variant='danger'>Danger</Button>
      <Button variant='ghost'>Ghost</Button>
    </div>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex flex-col gap-6'>
      <div>
        <div className='mb-2 text-xs text-black-clear-45-v2'>Text only</div>
        <div className='flex items-end gap-2'>
          {sizeOptions.map(size => (
            <Button key={size} size={size}>
              {size}px
            </Button>
          ))}
        </div>
      </div>
      <div>
        <div className='mb-2 text-xs text-black-clear-45-v2'>With icon</div>
        <div className='flex items-end gap-2'>
          {sizeOptions.map(size => (
            <Button
              key={size}
              size={size}
              startContent={<EarthIcon />}
              aria-label={`${size}px button with icon`}
            >
              {size}px
            </Button>
          ))}
        </div>
      </div>
    </div>
  ),
  play: async ({ canvas }) => {
    for (const size of sizeOptions) {
      const button = canvas.getByRole('button', { name: `${size}px` });
      const buttonWithIcon = canvas.getByRole('button', { name: `${size}px button with icon` });
      const icon = buttonWithIcon.querySelector('svg');
      await expect(button.getBoundingClientRect().height).toBe(size);
      await expect(buttonWithIcon.getBoundingClientRect().height).toBe(size);
      await expect(icon?.getBoundingClientRect().height).toBe(iconSizeByButtonSize[size]);
      await expect(icon?.getBoundingClientRect().width).toBe(iconSizeByButtonSize[size]);
    }
  },
};

export const LegacySizeAliases: Story = {
  render: () => (
    <div className='flex items-end gap-2'>
      <Button size='xs'>XS · 20px</Button>
      <Button size='sm'>SM · 24px</Button>
      <Button size='md'>MD · 32px</Button>
      <Button size='lg'>LG · 40px</Button>
      <Button size='xl'>XL · 48px</Button>
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <div className='flex items-center gap-4'>
      <Button variant='brand' isDisabled>
        Brand Disabled
      </Button>
      <Button variant='primary' isDisabled>
        Primary Disabled
      </Button>
      <Button variant='secondary' isDisabled>
        Secondary Disabled
      </Button>
      <Button variant='outline' isDisabled>
        Outline Disabled
      </Button>
      <Button variant='danger' isDisabled>
        Danger Disabled
      </Button>
      <Button variant='ghost' isDisabled>
        Ghost Disabled
      </Button>
    </div>
  ),
};

// Proves the shared preview actually loaded tailwind + design tokens:
// `bg-button-solid-brand-v2` resolves to `#0cba8c` from tokens.js (light theme).
export const CssCheck: Story = {
  args: { variant: 'brand', size: 'md', children: 'Brand' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: /brand/i });
    await expect(getComputedStyle(button).backgroundColor).toBe('rgb(12, 186, 140)');
  },
};

export const WithIcon: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <div className='flex items-center gap-4'>
        <Button variant='brand' startContent={<EarthIcon />}>
          Brand
        </Button>
        <Button variant='primary' startContent={<EarthIcon />}>
          Primary
        </Button>
        <Button variant='secondary' startContent={<EarthIcon />}>
          Secondary
        </Button>
        <Button variant='outline' startContent={<EarthIcon />}>
          Outline
        </Button>
        <Button variant='danger' startContent={<EarthIcon />}>
          Danger
        </Button>
        <Button variant='ghost' startContent={<EarthIcon />}>
          Ghost
        </Button>
      </div>
      <div className='flex items-end gap-2'>
        {sizeOptions.map(size => (
          <Button key={size} size={size} startContent={<EarthIcon />}>
            {size}px
          </Button>
        ))}
      </div>
    </div>
  ),
};
