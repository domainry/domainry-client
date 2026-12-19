import type { Meta, StoryObj } from '@storybook/react';
import {
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  DropdownSection,
  Button,
} from '../src/v2';

const CopyIcon = () => (
  <svg width='16' height='16' viewBox='0 0 16 16' fill='currentColor'>
    <path d='M4 4V2a1 1 0 011-1h9a1 1 0 011 1v9a1 1 0 01-1 1h-2v2a1 1 0 01-1 1H2a1 1 0 01-1-1V5a1 1 0 011-1h2zm2 0h5a1 1 0 011 1v5h2V2H5v2z' />
  </svg>
);

const EditIcon = () => (
  <svg width='16' height='16' viewBox='0 0 16 16' fill='currentColor'>
    <path d='M12.146 1.146a.5.5 0 01.708 0l2 2a.5.5 0 010 .708l-9 9a.5.5 0 01-.168.11l-4 1.5a.5.5 0 01-.638-.638l1.5-4a.5.5 0 01.11-.168l9-9zM11.207 4L12 3.207 12.793 4 12 4.793 11.207 4zm-1 1L3 12.207V13h.793L11 5.793 10.207 5z' />
  </svg>
);

const DeleteIcon = () => (
  <svg width='16' height='16' viewBox='0 0 16 16' fill='currentColor'>
    <path d='M5.5 5.5a.5.5 0 01.5.5v6a.5.5 0 01-1 0V6a.5.5 0 01.5-.5zm2.5.5a.5.5 0 00-1 0v6a.5.5 0 001 0V6zm3 .5a.5.5 0 01.5.5v6a.5.5 0 01-1 0V6a.5.5 0 01.5-.5z' />
    <path
      fillRule='evenodd'
      d='M14.5 3a1 1 0 01-1 1H13v9a2 2 0 01-2 2H5a2 2 0 01-2-2V4h-.5a1 1 0 010-2h3a1 1 0 011-1h3a1 1 0 011 1h3a1 1 0 011 1zM4.118 4L4 4.059V13a1 1 0 001 1h6a1 1 0 001-1V4.059L11.882 4H4.118z'
    />
  </svg>
);

const meta: Meta<typeof Dropdown> = {
  title: 'v2/Dropdown',
  component: Dropdown,
};

export default meta;
type Story = StoryObj<typeof Dropdown>;

export const Default: Story = {
  render: () => (
    <Dropdown>
      <DropdownTrigger>
        <Button variant='secondary'>Open Menu</Button>
      </DropdownTrigger>
      <DropdownMenu aria-label='Actions'>
        <DropdownItem key='new'>New file</DropdownItem>
        <DropdownItem key='copy'>Copy link</DropdownItem>
        <DropdownItem key='edit'>Edit file</DropdownItem>
        <DropdownItem key='delete'>Delete file</DropdownItem>
      </DropdownMenu>
    </Dropdown>
  ),
};

export const WithSections: Story = {
  render: () => (
    <Dropdown>
      <DropdownTrigger>
        <Button variant='secondary'>Actions</Button>
      </DropdownTrigger>
      <DropdownMenu aria-label='Actions'>
        <DropdownSection title='Actions' showDivider>
          <DropdownItem key='new'>New file</DropdownItem>
          <DropdownItem key='copy'>Copy link</DropdownItem>
          <DropdownItem key='edit'>Edit file</DropdownItem>
        </DropdownSection>
        <DropdownSection title='Danger Zone'>
          <DropdownItem key='delete' className='text-status-error-error-v2'>
            Delete file
          </DropdownItem>
        </DropdownSection>
      </DropdownMenu>
    </Dropdown>
  ),
};

export const WithDescription: Story = {
  render: () => (
    <Dropdown>
      <DropdownTrigger>
        <Button variant='secondary'>Menu with Descriptions</Button>
      </DropdownTrigger>
      <DropdownMenu aria-label='Actions'>
        <DropdownItem key='new' description='Create a new file in the project'>
          New file
        </DropdownItem>
        <DropdownItem key='copy' description='Copy the file link to clipboard'>
          Copy link
        </DropdownItem>
        <DropdownItem key='edit' description='Open the file in editor'>
          Edit file
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  ),
};

export const WithStartContent: Story = {
  render: () => (
    <Dropdown>
      <DropdownTrigger>
        <Button variant='secondary'>Menu with Icons</Button>
      </DropdownTrigger>
      <DropdownMenu aria-label='Actions'>
        <DropdownItem key='copy' startContent={<CopyIcon />}>
          Copy
        </DropdownItem>
        <DropdownItem key='edit' startContent={<EditIcon />}>
          Edit
        </DropdownItem>
        <DropdownItem
          key='delete'
          startContent={<DeleteIcon />}
          className='text-status-error-error-v2'
        >
          Delete
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Dropdown>
      <DropdownTrigger>
        <Button variant='secondary'>Menu with Disabled Items</Button>
      </DropdownTrigger>
      <DropdownMenu aria-label='Actions' disabledKeys={['copy', 'edit']}>
        <DropdownItem key='new'>New file</DropdownItem>
        <DropdownItem key='copy'>Copy link (disabled)</DropdownItem>
        <DropdownItem key='edit'>Edit file (disabled)</DropdownItem>
        <DropdownItem key='delete'>Delete file</DropdownItem>
      </DropdownMenu>
    </Dropdown>
  ),
};

export const SingleSelection: Story = {
  render: () => (
    <Dropdown>
      <DropdownTrigger>
        <Button variant='secondary'>Single Selection</Button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label='Select option'
        selectionMode='single'
        defaultSelectedKeys={['option1']}
      >
        <DropdownItem key='option1'>Option 1</DropdownItem>
        <DropdownItem key='option2'>Option 2</DropdownItem>
        <DropdownItem key='option3'>Option 3</DropdownItem>
      </DropdownMenu>
    </Dropdown>
  ),
};

export const MultipleSelection: Story = {
  render: () => (
    <Dropdown closeOnSelect={false}>
      <DropdownTrigger>
        <Button variant='secondary'>Multiple Selection</Button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label='Select options'
        selectionMode='multiple'
        defaultSelectedKeys={['option1', 'option3']}
      >
        <DropdownItem key='option1'>Option 1</DropdownItem>
        <DropdownItem key='option2'>Option 2</DropdownItem>
        <DropdownItem key='option3'>Option 3</DropdownItem>
        <DropdownItem key='option4'>Option 4</DropdownItem>
      </DropdownMenu>
    </Dropdown>
  ),
};
