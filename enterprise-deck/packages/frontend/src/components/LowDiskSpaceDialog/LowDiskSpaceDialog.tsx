import { Trans } from '@lingui/react/macro';
import { useLingui } from '@lingui/react';
import { Modal, ModalContent } from '@verdent/design';
import { WarnFillingIcon } from '@verdent/design/icons';
import { ipcService } from '../../services/IPCService';

interface DiskWarning {
  path: string;
  label: 'app' | 'workspace';
  usagePercent: number;
  freeBytes: number;
}

interface LowDiskSpaceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  warnings: DiskWarning[];
  capacityError: boolean;
}

const isMac = navigator.userAgent.includes('Mac');

function getDiskRoot(warningPath: string): string {
  const match = warningPath.match(/^([A-Za-z]:)/);
  return match ? match[1] : warningPath;
}

export const LowDiskSpaceDialog: React.FC<LowDiskSpaceDialogProps> = ({
  isOpen,
  onClose,
  warnings,
  capacityError,
}) => {
  useLingui();

  const diskLocation =
    warnings.length > 0 ? [...new Set(warnings.map(w => getDiskRoot(w.path)))].join(', ') : '';
  const showCapacityFallback = capacityError && warnings.length === 0;

  const handleCleanUp = () => {
    if (isMac) {
      ipcService.fileExplorer.revealInFinder('/');
    } else {
      const roots = [...new Set(warnings.map(w => getDiskRoot(w.path)))];
      for (const root of roots) {
        ipcService.fileExplorer.revealInFinder(`${root}\\`);
      }
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size='sm'
      hideCloseButton
      classNames={{ wrapper: 'items-center', base: 'max-w-[calc(24rem-60px)]' }}
    >
      <ModalContent className='flex flex-col items-center gap-5 pt-5 pb-4 px-4 backdrop-blur-[15px] bg-background-deck-overlay-modal-v2 border border-black-clear-6-v2 rounded-md shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)]'>
        {onModalClose => (
          <>
            <div className='flex flex-col items-center gap-2 w-full'>
              <WarnFillingIcon className='w-6 h-6 text-warning-500 shrink-0' />
              <div className='flex flex-col items-center gap-1 w-full'>
                <p className='text-sm font-semibold leading-[22px] text-black-clear-85-v2 text-center w-full'>
                  {showCapacityFallback ? (
                    <Trans>Storage Limit Reached</Trans>
                  ) : (
                    <Trans>Low Disk Space</Trans>
                  )}
                </p>
                <p className='text-xs leading-[18px] text-black-clear-45-v2 w-full'>
                  {showCapacityFallback ? (
                    <Trans>
                      Verdent could not save your message because the storage capacity, quota, or
                      file limit was reached. Free up storage and try again.
                    </Trans>
                  ) : isMac ? (
                    <Trans>
                      Your Mac&apos;s available storage is almost full. Please free up some space to
                      continue.
                    </Trans>
                  ) : (
                    <Trans>
                      The disk &quot;{diskLocation}&quot; is almost full. Please free up some space
                      to continue.
                    </Trans>
                  )}
                </p>
              </div>
            </div>
            {showCapacityFallback ? (
              <button
                type='button'
                onClick={onModalClose}
                className='w-full h-8 min-w-[60px] rounded bg-button-solid-main-v2 text-[13px] font-semibold leading-5 text-white-clear-100-v2'
              >
                <Trans>Got it</Trans>
              </button>
            ) : (
              <div className='flex gap-2 w-full'>
                <button
                  type='button'
                  onClick={onModalClose}
                  className='flex-1 h-8 min-w-[60px] rounded bg-black-clear-6-v2 text-[13px] font-semibold leading-5 text-black-clear-85-v2'
                >
                  <Trans>Remind me later</Trans>
                </button>
                <button
                  type='button'
                  onClick={handleCleanUp}
                  className='flex-1 h-8 min-w-[60px] rounded bg-button-solid-main-v2 text-[13px] font-semibold leading-5 text-white-clear-100-v2'
                >
                  <Trans>Clean up</Trans>
                </button>
              </div>
            )}
          </>
        )}
      </ModalContent>
    </Modal>
  );
};
