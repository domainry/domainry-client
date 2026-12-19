import { Modal } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { AutomationJobModalVisual } from './AutomationJobModalVisual';
import type { AutomationsModel } from './AutomationsModel';

export const AutomationJobModal = observer(function AutomationJobModal({ model }: { model: AutomationsModel }) {
  if (!model.modalDraft || !model.modalMode) return null;

  return (
    <Modal
      isOpen
      onOpenChange={open => !open && model.closeModal()}
      placement='center'
      hideCloseButton
      isDismissable={false}
      className='w-[560px] max-w-[calc(100vw-32px)]'
      classNames={{
        base: 'rounded-xl bg-transparent shadow-none',
        header: 'hidden',
        body: 'overflow-visible p-0',
        footer: 'hidden',
      }}
      header={<span />}
      footerContent={<span/>}
    >
      <AutomationJobModalVisual model={model} />
    </Modal>
  );
});
