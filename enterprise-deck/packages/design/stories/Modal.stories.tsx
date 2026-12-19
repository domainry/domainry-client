import type { Meta, StoryObj } from '@storybook/react';
import { useDisclosure } from '@heroui/react';
import { Modal, AlertModal, Button } from '../src/v2';

const WarningIcon = () => (
  <svg width='24' height='24' viewBox='0 0 24 24' fill='none'>
    <path
      d='M12 9v4m0 4h.01M4.93 19h14.14c1.13 0 1.84-1.23 1.27-2.2L13.27 4.6c-.57-.97-1.97-.97-2.54 0L3.66 16.8c-.57.97.14 2.2 1.27 2.2z'
      stroke='#F79E42'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </svg>
);

const ErrorIcon = () => (
  <svg width='24' height='24' viewBox='0 0 24 24' fill='none'>
    <path
      d='M12 9v4m0 4h.01M12 2a10 10 0 100 20 10 10 0 000-20z'
      stroke='#FE4747'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </svg>
);

const InfoIcon = () => (
  <svg width='24' height='24' viewBox='0 0 24 24' fill='none'>
    <path
      d='M12 16v-4m0-4h.01M12 2a10 10 0 100 20 10 10 0 000-20z'
      stroke='#387BFF'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </svg>
);

const meta: Meta<typeof Modal> = {
  title: 'v2/Modal',
  component: Modal,
  argTypes: {
    footerLayout: { control: 'select', options: ['horizontal', 'vertical'] },
    footerAlign: {
      control: 'select',
      options: ['end', 'stretch'],
      if: { arg: 'footerLayout', neq: 'vertical' },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Modal>;

const ModalWithState = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Modal</Button>
      <Modal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        onConfirm={() => {
          console.log('Confirmed');
          onOpenChange();
        }}
      >
        <p>This is the modal content. You can put anything here.</p>
      </Modal>
    </>
  );
};

export const Default: Story = {
  render: args => <ModalWithState {...args} />,
};

const ModalWithHeader = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Modal with Header</Button>
      <Modal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        header='Modal Title'
        onConfirm={() => onOpenChange()}
      >
        <p>This modal has a header section.</p>
      </Modal>
    </>
  );
};

export const WithHeader: Story = {
  render: args => <ModalWithHeader {...args} />,
};

const ModalVerticalButtons = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Vertical Layout</Button>
      <Modal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        footerLayout='vertical'
        confirmText='Save Changes'
        cancelText='Discard'
        onConfirm={() => onOpenChange()}
      >
        <p>Buttons are stacked vertically in this layout.</p>
      </Modal>
    </>
  );
};

export const VerticalButtons: Story = {
  render: args => <ModalVerticalButtons {...args} />,
};

const ModalHorizontalStretch = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Stretch Layout</Button>
      <Modal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        footerLayout='horizontal'
        footerAlign='stretch'
        onConfirm={() => onOpenChange()}
      >
        <p>Buttons stretch to fill the available width.</p>
      </Modal>
    </>
  );
};

export const HorizontalStretch: Story = {
  render: args => <ModalHorizontalStretch {...args} />,
};

const ModalCustomButtonText = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Custom Text Modal</Button>
      <Modal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        confirmText='Yes, Delete'
        cancelText='No, Keep It'
        onConfirm={() => onOpenChange()}
      >
        <p>Are you sure you want to delete this item?</p>
      </Modal>
    </>
  );
};

export const CustomButtonText: Story = {
  render: args => <ModalCustomButtonText {...args} />,
};

const ModalCustomButtonProps = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Custom Button Props</Button>
      <Modal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        confirmText='Delete'
        confirmButtonProps={{ variant: 'brand' }}
        cancelButtonProps={{ variant: 'secondary' }}
        onConfirm={() => onOpenChange()}
      >
        <p>The confirm button uses the brand variant.</p>
      </Modal>
    </>
  );
};

export const CustomButtonProps: Story = {
  render: args => <ModalCustomButtonProps {...args} />,
};

const ModalLongContent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Long Content Modal</Button>
      <Modal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        header='Terms and Conditions'
        onConfirm={() => onOpenChange()}
      >
        <div className='space-y-4'>
          {Array.from({ length: 20 }, (_, i) => (
            <p key={i}>
              Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
              incididunt ut labore et dolore magna aliqua.
            </p>
          ))}
        </div>
      </Modal>
    </>
  );
};

export const LongContent: Story = {
  render: args => <ModalLongContent {...args} />,
};

const AlertDefaultComponent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Alert Modal</Button>
      <AlertModal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        icon={<WarningIcon />}
        title='Are you sure you want to delete this?'
        description='This action cannot be undone. Once deleted, the item will be permanently removed.'
        confirmText='Delete'
        cancelText='Cancel'
        onConfirm={() => onOpenChange()}
      />
    </>
  );
};

export const AlertDefault: StoryObj<typeof AlertModal> = {
  render: args => <AlertDefaultComponent {...args} />,
};

const AlertVerticalButtonsComponent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Alert (Vertical)</Button>
      <AlertModal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        icon={<WarningIcon />}
        title='Confirm Action'
        description='Are you sure you want to proceed with this action?'
        footerLayout='vertical'
        confirmText='Yes, Proceed'
        cancelText='No, Go Back'
        onConfirm={() => onOpenChange()}
      />
    </>
  );
};

export const AlertVerticalButtons: StoryObj<typeof AlertModal> = {
  render: args => <AlertVerticalButtonsComponent {...args} />,
};

const AlertWarningComponent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Warning Alert</Button>
      <AlertModal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        icon={<WarningIcon />}
        title='Warning'
        description='You are about to perform a potentially risky operation. Please review your changes carefully.'
        confirmText='I Understand'
        cancelText='Cancel'
        onConfirm={() => onOpenChange()}
      />
    </>
  );
};

export const AlertWarning: StoryObj<typeof AlertModal> = {
  render: args => <AlertWarningComponent {...args} />,
};

const AlertErrorComponent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Error Alert</Button>
      <AlertModal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        icon={<ErrorIcon />}
        title='Delete Account'
        description='This will permanently delete your account and all associated data. This action is irreversible.'
        confirmText='Delete Forever'
        confirmButtonProps={{
          variant: 'danger',
        }}
        cancelText='Keep Account'
        onConfirm={() => onOpenChange()}
      />
    </>
  );
};

export const AlertError: StoryObj<typeof AlertModal> = {
  render: args => <AlertErrorComponent {...args} />,
};

const AlertInfoComponent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Info Alert</Button>
      <AlertModal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        icon={<InfoIcon />}
        title='Information'
        description='Your session will expire in 5 minutes. Please save your work to avoid losing any changes.'
        confirmText='Got It'
        cancelText='Dismiss'
        onConfirm={() => onOpenChange()}
      />
    </>
  );
};

export const AlertInfo: StoryObj<typeof AlertModal> = {
  render: args => <AlertInfoComponent {...args} />,
};

const AlertWithoutIconComponent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Alert (No Icon)</Button>
      <AlertModal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        title='Simple Confirmation'
        description='Do you want to save your changes before leaving?'
        confirmText='Save'
        cancelText="Don't Save"
        onConfirm={() => onOpenChange()}
      />
    </>
  );
};

export const AlertWithoutIcon: StoryObj<typeof AlertModal> = {
  render: args => <AlertWithoutIconComponent {...args} />,
};

const AlertDescriptionOnlyComponent = (args: any) => {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  return (
    <>
      <Button onPress={onOpen}>Open Description Only</Button>
      <AlertModal
        {...args}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        description='Your changes have been saved successfully.'
        confirmText='OK'
        cancelText='Close'
        onConfirm={() => onOpenChange()}
      />
    </>
  );
};

export const AlertDescriptionOnly: StoryObj<typeof AlertModal> = {
  render: args => <AlertDescriptionOnlyComponent {...args} />,
};
