import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Button, cn } from '@verdent/design';
import { AlertTriangle } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../../ElectronModal';

export type SaveConflictResolution = 'overwrite' | 'revert' | 'compare';

interface ResolutionOption {
  id: SaveConflictResolution;
  label: string;
  description: string;
}

export interface SaveConflictModalProps {
  isOpen: boolean;
  fileName: string;
  onResolve: (resolution: SaveConflictResolution) => void;
  onClose: () => void;
}

const SaveConflictContent = observer((props: Omit<SaveConflictModalProps, 'isOpen'>) => {
  useLingui();
  const RESOLUTIONS: ResolutionOption[] = [
    {
      id: 'overwrite',
      label: t`Overwrite`,
      description: t`Save your changes and overwrite the external modifications`,
    },
    {
      id: 'revert',
      label: t`Revert`,
      description: t`Discard your changes and load the external modifications`,
    },
    {
      id: 'compare',
      label: t`Compare`,
      description: t`Open a diff view to compare your changes with external modifications`,
    },
  ];

  const { fileName, onResolve, onClose } = props;
  const [selectedResolution, setSelectedResolution] = useState<SaveConflictResolution>('overwrite');
  const [isResolving, setIsResolving] = useState(false);

  const handleResolve = async () => {
    if (isResolving) return;

    setIsResolving(true);
    try {
      onResolve(selectedResolution);
    } finally {
      setIsResolving(false);
    }
  };

  const getButtonLabel = () => {
    if (isResolving) return t`Resolving…`;
    switch (selectedResolution) {
      case 'overwrite':
        return t`Overwrite`;
      case 'revert':
        return t`Revert`;
      case 'compare':
        return t`Compare`;
    }
  };

  return (
    <>
      <div className='flex items-center gap-2'>
        <AlertTriangle size={20} className='flex-none text-warning-500' />
        <div className='flex-auto text-[16px] font-[900]'>
          <Trans>Save conflict</Trans>
        </div>
      </div>

      <div className='px-3 py-2 bg-clear-50 mt-3 rounded-[4px]'>
        <div className='text-[13px] text-clear-700'>
          <Trans>
            The file <span className='font-semibold'>{fileName}</span> has been modified externally.
          </Trans>
        </div>
      </div>

      <div className='mt-3 space-y-1'>
        {RESOLUTIONS.map(resolution => (
          <div
            key={resolution.id}
            role='button'
            onClick={() => setSelectedResolution(resolution.id)}
            className={cn(
              'px-3 py-2 rounded-[4px] cursor-pointer transition-colors',
              'border',
              selectedResolution === resolution.id
                ? 'border-clear-400 bg-clear-100'
                : 'border-transparent hover:bg-clear-50',
            )}
          >
            <div className='flex items-center gap-2'>
              <div
                className={cn(
                  'w-4 h-4 rounded-full border-2 flex items-center justify-center',
                  selectedResolution === resolution.id ? 'border-clear-700' : 'border-clear-300',
                )}
              >
                {selectedResolution === resolution.id && (
                  <div className='w-2 h-2 rounded-full bg-clear-700' />
                )}
              </div>
              <span className='text-[14px] font-medium text-clear-900'>{resolution.label}</span>
            </div>
            <div className='text-[12px] text-clear-600 ml-6 mt-0.5'>{resolution.description}</div>
          </div>
        ))}
      </div>

      <div className='flex items-center justify-end gap-2 mt-4'>
        <Button
          variant='flat'
          size='sm'
          className='text-[12px] rounded-[4px] bg-clear-100 dark:bg-clear-300'
          onPress={onClose}
          isDisabled={isResolving}
        >
          <Trans>Cancel</Trans>
        </Button>
        <Button
          size='sm'
          variant='solid'
          className='rounded-[4px] bg-clear-900 text-clear-reverse-800'
          onPress={handleResolve}
          isLoading={isResolving}
        >
          {getButtonLabel()}
        </Button>
      </div>
    </>
  );
});

export const SaveConflictModal = (props: SaveConflictModalProps) => {
  const { isOpen, fileName, onResolve, onClose } = props;

  return (
    <Modal
      hideCloseButton
      backdrop='transparent'
      isOpen={isOpen}
      onClose={onClose}
      classNames={{
        wrapper: '!min-h-0 h-auto items-start pt-[20vh]',
      }}
    >
      <ModalContent className='w-[340px] max-w-[auto] popover px-4 py-4'>
        {isOpen && (
          <SaveConflictContent fileName={fileName} onResolve={onResolve} onClose={onClose} />
        )}
      </ModalContent>
    </Modal>
  );
};
