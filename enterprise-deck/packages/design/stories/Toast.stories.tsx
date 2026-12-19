import type { Meta, StoryObj } from '@storybook/react';
import { Toast, ToastProvider } from '../src/v2';
import { SearchIcon } from '../src/icons';

const meta: Meta = {
  title: 'v2/Toast',
  decorators: [
    Story => (
      <>
        <ToastProvider />
        <Story />
      </>
    ),
  ],
};

export default meta;
type Story = StoryObj;

export const CustomIcon: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <button
        className='px-4 py-2 bg-black-clear-6-v2 rounded text-sm'
        onClick={() =>
          Toast.show({
            icon: <SearchIcon size={16} className='text-status-info-info-v2' />,
            description: 'Custom icon toast message',
          })
        }
      >
        Show Toast with Custom Icon
      </button>
      <button
        className='px-4 py-2 bg-black-clear-6-v2 rounded text-sm'
        onClick={() =>
          Toast.show({
            icon: <SearchIcon size={16} className='text-status-info-info-v2' />,
            title: 'Custom Icon',
            description: 'Toast with custom icon and title',
          })
        }
      >
        Show Toast with Custom Icon + Title
      </button>
    </div>
  ),
};

export const Success: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <button
        className='px-4 py-2 bg-status-success-success-v2 text-white rounded text-sm'
        onClick={() => Toast.success('Operation completed successfully')}
      >
        Success (No Title)
      </button>
      <button
        className='px-4 py-2 bg-status-success-success-v2 text-white rounded text-sm'
        onClick={() =>
          Toast.success({
            title: 'Success',
            description: 'Your changes have been saved successfully',
          })
        }
      >
        Success (With Title)
      </button>
    </div>
  ),
};

export const Error: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <button
        className='px-4 py-2 bg-status-error-error-v2 text-white rounded text-sm'
        onClick={() => Toast.error('Failed to load file')}
      >
        Error (No Title)
      </button>
      <button
        className='px-4 py-2 bg-status-error-error-v2 text-white rounded text-sm'
        onClick={() =>
          Toast.error({
            title: 'Failed to load file',
            description: 'Failed to load file. Please try again later.',
          })
        }
      >
        Error (With Title)
      </button>
    </div>
  ),
};

export const Warning: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <button
        className='px-4 py-2 bg-status-warning-warning-v2 text-white rounded text-sm'
        onClick={() => Toast.warning('Please check your input')}
      >
        Warning (No Title)
      </button>
      <button
        className='px-4 py-2 bg-status-warning-warning-v2 text-white rounded text-sm'
        onClick={() =>
          Toast.warning({
            title: 'Warning',
            description: 'Your session will expire in 5 minutes',
          })
        }
      >
        Warning (With Title)
      </button>
    </div>
  ),
};

export const Info: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <button
        className='px-4 py-2 bg-status-info-info-v2 text-white rounded text-sm'
        onClick={() => Toast.info('This is a helpful hint')}
      >
        Info (No Title)
      </button>
      <button
        className='px-4 py-2 bg-status-info-info-v2 text-white rounded text-sm'
        onClick={() =>
          Toast.info({
            title: 'Information',
            description: 'You can customize settings in the preferences panel',
          })
        }
      >
        Info (With Title)
      </button>
    </div>
  ),
};

export const Action: Story = {
  render: () => (
    <div className='flex flex-col gap-4'>
      <button
        className='px-4 py-2 bg-status-info-info-v2 text-white rounded text-sm'
        onClick={() => Toast.action('Click to continue')}
      >
        Action (No Title)
      </button>
      <button
        className='px-4 py-2 bg-status-info-info-v2 text-white rounded text-sm'
        onClick={() =>
          Toast.action({
            title: 'Action Required',
            description: 'Please review and confirm your changes',
          })
        }
      >
        Action (With Title)
      </button>
    </div>
  ),
};

export const AllTypes: Story = {
  render: () => (
    <div className='flex flex-col gap-4 max-w-md'>
      <h3 className='text-lg font-semibold'>Without Title</h3>
      <div className='flex flex-wrap gap-2'>
        <button
          className='px-3 py-1.5 bg-status-success-success-v2 text-white rounded text-xs'
          onClick={() => Toast.success('Success message')}
        >
          Success
        </button>
        <button
          className='px-3 py-1.5 bg-status-error-error-v2 text-white rounded text-xs'
          onClick={() => Toast.error('Error message')}
        >
          Error
        </button>
        <button
          className='px-3 py-1.5 bg-status-warning-warning-v2 text-white rounded text-xs'
          onClick={() => Toast.warning('Warning message')}
        >
          Warning
        </button>
        <button
          className='px-3 py-1.5 bg-status-info-info-v2 text-white rounded text-xs'
          onClick={() => Toast.info('Info message')}
        >
          Info
        </button>
        <button
          className='px-3 py-1.5 bg-status-info-info-v2 text-white rounded text-xs'
          onClick={() => Toast.action('Action message')}
        >
          Action
        </button>
      </div>

      <h3 className='text-lg font-semibold mt-4'>With Title</h3>
      <div className='flex flex-wrap gap-2'>
        <button
          className='px-3 py-1.5 bg-status-success-success-v2 text-white rounded text-xs'
          onClick={() =>
            Toast.success({ title: 'Success', description: 'Operation completed successfully' })
          }
        >
          Success
        </button>
        <button
          className='px-3 py-1.5 bg-status-error-error-v2 text-white rounded text-xs'
          onClick={() => Toast.error({ title: 'Error', description: 'Something went wrong' })}
        >
          Error
        </button>
        <button
          className='px-3 py-1.5 bg-status-warning-warning-v2 text-white rounded text-xs'
          onClick={() =>
            Toast.warning({ title: 'Warning', description: 'Please check your input' })
          }
        >
          Warning
        </button>
        <button
          className='px-3 py-1.5 bg-status-info-info-v2 text-white rounded text-xs'
          onClick={() => Toast.info({ title: 'Info', description: 'This is helpful information' })}
        >
          Info
        </button>
        <button
          className='px-3 py-1.5 bg-status-info-info-v2 text-white rounded text-xs'
          onClick={() => Toast.action({ title: 'Action', description: 'Click to continue' })}
        >
          Action
        </button>
      </div>

      <h3 className='text-lg font-semibold mt-4'>Options</h3>
      <div className='flex flex-wrap gap-2'>
        <button
          className='px-3 py-1.5 bg-black-clear-6-v2 rounded text-xs'
          onClick={() =>
            Toast.info({
              description: 'This toast will disappear in 2 seconds',
              timeout: 2000,
            })
          }
        >
          Custom Timeout (2s)
        </button>
        <button
          className='px-3 py-1.5 bg-black-clear-6-v2 rounded text-xs'
          onClick={() =>
            Toast.info({
              description: 'This toast has no close button',
              hideCloseButton: true,
            })
          }
        >
          Hide Close Button
        </button>
      </div>
    </div>
  ),
};
