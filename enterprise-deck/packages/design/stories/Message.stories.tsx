import type { Meta, StoryObj } from '@storybook/react';
import { MessageItem, Message, MessageProvider } from '../src/v2';
import { useEffect } from 'react';

const meta: Meta<typeof MessageItem> = {
  title: 'v2/Message',
  component: MessageItem,
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MessageItem>;

export const Success: Story = {
  args: {
    id: '1',
    type: 'success',
    content: 'Mode name already exists',
    duration: 999999,
    onClose: () => {},
  },
};

export const Error: Story = {
  args: {
    id: '2',
    type: 'error',
    content: 'Operation failed, please try again',
    duration: 999999,
    onClose: () => {},
  },
};

export const Warning: Story = {
  args: {
    id: '3',
    type: 'warning',
    content: 'This action may cause data loss',
    duration: 999999,
    onClose: () => {},
  },
};

export const Info: Story = {
  args: {
    id: '4',
    type: 'info',
    content: 'New version available',
    duration: 999999,
    onClose: () => {},
  },
};

const AllTypesDemo = () => {
  return (
    <div className='flex flex-col gap-4'>
      <MessageItem
        id='s1'
        type='success'
        content='Mode name already exists'
        duration={999999}
        onClose={() => {}}
      />
      <MessageItem
        id='e1'
        type='error'
        content='Operation failed, please try again'
        duration={999999}
        onClose={() => {}}
      />
      <MessageItem
        id='w1'
        type='warning'
        content='This action may cause data loss'
        duration={999999}
        onClose={() => {}}
      />
      <MessageItem
        id='i1'
        type='info'
        content='New version available'
        duration={999999}
        onClose={() => {}}
      />
    </div>
  );
};

export const AllTypes: Story = {
  render: () => <AllTypesDemo />,
};

const InteractiveDemo = () => {
  useEffect(() => {
    const timer = setTimeout(() => {
      Message.success('Success message triggered!');
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className='flex flex-col gap-4'>
      <MessageProvider />
      <div className='flex gap-2'>
        <button
          className='px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700'
          onClick={() => Message.success('Success!')}
        >
          Show Success
        </button>
        <button
          className='px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700'
          onClick={() => Message.error('Error!')}
        >
          Show Error
        </button>
        <button
          className='px-4 py-2 bg-orange-500 text-white rounded hover:bg-orange-600'
          onClick={() => Message.warning('Warning!')}
        >
          Show Warning
        </button>
        <button
          className='px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700'
          onClick={() => Message.info('Info!')}
        >
          Show Info
        </button>
      </div>
    </div>
  );
};

export const Interactive: Story = {
  render: () => <InteractiveDemo />,
  parameters: {
    layout: 'fullscreen',
  },
};
