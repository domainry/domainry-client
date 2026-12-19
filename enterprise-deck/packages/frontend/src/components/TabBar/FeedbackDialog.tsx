import { Modal } from '@verdent/design/v2';

import { FeedbackSessionBody } from './FeedbackSessionBody';

export function FeedbackDialog({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      isOpen={isOpen}
      size='2xl'
      hideCloseButton
      onClose={onClose}
      classNames={{
        base: '!w-[560px] !max-w-[calc(100vw-32px)] rounded-[16px] border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 shadow-[0_4px_5px_rgba(0,0,0,0.1)] backdrop-blur-[15px]',
        body: 'min-h-0 max-h-none overflow-visible p-0',
        footer: '!hidden',
      }}
      footerContent={<span className='hidden' />}
    >
      {isOpen ? (
        <FeedbackSessionBody appearance='dialog' onClose={onClose} />
      ) : null}
    </Modal>
  );
}
