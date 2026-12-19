import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button, Modal } from '@verdent/design/v2';
import { createRoot } from 'react-dom/client';

export function showLocalProjectDeleteConfirmation(projectName: string): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  return new Promise(resolve => {
    let settled = false;
    const finish = (confirmed: boolean) => {
      if (settled) return;
      settled = true;
      renderModal(false);
      window.setTimeout(() => {
        root.unmount();
        container.remove();
      }, 300);
      resolve(confirmed);
    };
    const renderModal = (isOpen: boolean) => {
      root.render(
        <I18nProvider i18n={i18n}>
          <Modal
            isOpen={isOpen}
            onClose={() => finish(false)}
            showCloseButton
            header={<><Trans>Remove</Trans> {projectName}</>}
            footerContent={
              <div className='flex w-full justify-end gap-2'>
                <Button variant='secondary' size={32} onPress={() => finish(false)}>
                  <Trans>Cancel</Trans>
                </Button>
                <Button variant='danger' size={32} onPress={() => finish(true)}>
                  <Trans>Remove</Trans>
                </Button>
              </div>
            }
          >
            <p className='text-[13px] leading-5 text-black-clear-65-v2'>
              <Trans>
                This will only remove the workspace from Verdent. The project files and branches
                will not be affected.
              </Trans>
            </p>
          </Modal>
        </I18nProvider>,
      );
    };
    renderModal(true);
  });
}
