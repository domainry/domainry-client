import type { Meta, StoryObj } from '@storybook/react';
import { ArrowDownAIcon } from '../src/icons';
import {
  Button,
  ButtonGroup,
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
} from '../src/v2';

const meta: Meta<typeof ButtonGroup> = {
  title: 'v2/ButtonGroup',
  component: ButtonGroup,
  argTypes: {
    variant: {
      control: 'select',
      options: ['brand', 'primary', 'secondary', 'outline', 'danger', 'ghost'],
    },
    size: { control: 'select', options: [20, 24, 28, 32, 36, 40, 48] },
    isDisabled: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof ButtonGroup>;

export const Default: Story = {
  render: args => (
    <ButtonGroup {...args}>
      <Button>One</Button>
      <Button>Two</Button>
      <Button>Three</Button>
    </ButtonGroup>
  ),
  args: {
    variant: 'brand',
    size: 'md',
  },
};

export const WithDropdown: Story = {
  render: args => (
    <div className='flex flex-col gap-4 items-start'>
      <ButtonGroup variant='brand'>
        <Button>Brand Option</Button>
        <Dropdown placement='bottom-end'>
          <DropdownTrigger>
            <Button className='!min-w-0 !px-2'>
              <ArrowDownAIcon />
            </Button>
          </DropdownTrigger>
          <DropdownMenu>
            <DropdownItem key='1'>Item 1</DropdownItem>
            <DropdownItem key='2'>Item 2</DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </ButtonGroup>

      <ButtonGroup variant='primary'>
        <Button>Primary Option</Button>
        <Dropdown placement='bottom-end'>
          <DropdownTrigger>
            <Button className='!min-w-0 !px-2'>
              <ArrowDownAIcon />
            </Button>
          </DropdownTrigger>
          <DropdownMenu>
            <DropdownItem key='1'>Item 1</DropdownItem>
            <DropdownItem key='2'>Item 2</DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </ButtonGroup>

      <ButtonGroup variant='secondary'>
        <Button>Secondary Option</Button>
        <Dropdown placement='bottom-end'>
          <DropdownTrigger>
            <Button className='!min-w-0 !px-2'>
              <ArrowDownAIcon />
            </Button>
          </DropdownTrigger>
          <DropdownMenu>
            <DropdownItem key='1'>Item 1</DropdownItem>
            <DropdownItem key='2'>Item 2</DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </ButtonGroup>
    </div>
  ),
};

export const AllVariants: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <ButtonGroup variant='brand'>
        <Button>Brand One</Button>
        <Button>Brand Two</Button>
        <Button>Brand Three</Button>
      </ButtonGroup>
      <ButtonGroup variant='primary'>
        <Button>Primary One</Button>
        <Button>Primary Two</Button>
        <Button>Primary Three</Button>
      </ButtonGroup>
      <ButtonGroup variant='secondary'>
        <Button>Secondary One</Button>
        <Button>Secondary Two</Button>
        <Button>Secondary Three</Button>
      </ButtonGroup>
    </div>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <div className='flex flex-col items-start gap-4'>
      {[20, 24, 28, 32, 36, 40, 48].map(size => (
        <ButtonGroup key={size} size={size as 20 | 24 | 28 | 32 | 36 | 40 | 48}>
          <Button>{size}px One</Button>
          <Button>{size}px Two</Button>
        </ButtonGroup>
      ))}
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <ButtonGroup isDisabled>
      <Button>One</Button>
      <Button>Two</Button>
      <Button>Three</Button>
    </ButtonGroup>
  ),
};
