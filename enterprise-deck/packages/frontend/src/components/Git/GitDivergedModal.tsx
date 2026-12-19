import { t, plural } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button, cn } from '@verdent/design';
import { AlertTriangle } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { GitModel } from '../../models/GitModel';
import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../ElectronModal';

export type DivergedResolutionStrategy = 'rebase' | 'merge' | 'force-push' | 'discard-local';

interface GitDivergedModalProps {
  isOpen: boolean;
  onClose: () => void;
  gitModel: GitModel;
  onResolved?: () => void;
}

interface StrategyOption {
  id: DivergedResolutionStrategy;
  label: string;
  description: string;
  isDestructive?: boolean;
}

const getStrategies = (): StrategyOption[] => [
  {
    id: 'rebase',
    label: t`Rebase`,
    description: t`Replay your commits on top of remote changes`,
  },
  {
    id: 'merge',
    label: t`Merge`,
    description: t`Create a merge commit combining both histories`,
  },
  {
    id: 'force-push',
    label: t`Force Push`,
    description: t`Overwrite remote with your local commits`,
    isDestructive: true,
  },
  {
    id: 'discard-local',
    label: t`Discard local commits`,
    description: t`Reset to remote, losing your local commits`,
    isDestructive: true,
  },
];

const GitDivergedContent = observer((props: Omit<GitDivergedModalProps, 'isOpen'>) => {
  const { onClose, gitModel, onResolved } = props;
  const [selectedStrategy, setSelectedStrategy] = useState<DivergedResolutionStrategy>('rebase');
  const [isResolving, setIsResolving] = useState(false);

  const handleResolve = async () => {
    if (isResolving) return;

    setIsResolving(true);
    try {
      await gitModel.resolveDiverged(selectedStrategy);
      onClose();
      onResolved?.();
    } catch {
      // Error is handled in GitModel
    } finally {
      setIsResolving(false);
    }
  };

  const getButtonLabel = () => {
    if (isResolving) return t`Resolving…`;
    switch (selectedStrategy) {
      case 'rebase':
        return t`Rebase`;
      case 'merge':
        return t`Merge`;
      case 'force-push':
        return t`Force Push`;
      case 'discard-local':
        return t`Discard local commits`;
    }
  };

  const strategies = getStrategies();

  return (
    <>
      <div className='flex items-center gap-2'>
        <AlertTriangle size={20} className='flex-none text-warning-500' />
        <div className='flex-auto text-[16px] font-[900]'>
          <Trans>Branches Have Diverged</Trans>
        </div>
      </div>

      <div className='px-3 py-3 bg-clear-50 mt-4 rounded-[4px]'>
        <div className='text-[13px] text-clear-700'>
          <Trans>
            Your branch <span className='font-semibold'>{gitModel.branch}</span> and{' '}
            <span className='font-semibold'>{gitModel.upstream}</span> have diverged.
          </Trans>
        </div>
        <div className='text-[13px] text-clear-600 mt-1'>
          {gitModel.ahead > 0 &&
            plural(gitModel.ahead, { one: '# commit ahead', other: '# commits ahead' })}
          {gitModel.ahead > 0 && gitModel.behind > 0 && ' · '}
          {gitModel.behind > 0 &&
            plural(gitModel.behind, { one: '# commit behind', other: '# commits behind' })}
        </div>
      </div>

      <div className='mt-4 space-y-2'>
        {strategies.map(strategy => (
          <div
            key={strategy.id}
            role='button'
            onClick={() => setSelectedStrategy(strategy.id)}
            className={cn(
              'px-3 py-2 rounded-[4px] cursor-pointer transition-colors',
              'border',
              selectedStrategy === strategy.id
                ? 'border-clear-400 bg-clear-100'
                : 'border-transparent hover:bg-clear-50',
            )}
          >
            <div className='flex items-center gap-2'>
              <div
                className={cn(
                  'w-4 h-4 rounded-full border-2 flex items-center justify-center',
                  selectedStrategy === strategy.id ? 'border-clear-700' : 'border-clear-300',
                )}
              >
                {selectedStrategy === strategy.id && (
                  <div className='w-2 h-2 rounded-full bg-clear-700' />
                )}
              </div>
              <span
                className={cn(
                  'text-[14px] font-medium',
                  strategy.isDestructive ? 'text-warning-600' : 'text-clear-900',
                )}
              >
                {strategy.label}
              </span>
              {strategy.isDestructive && <AlertTriangle size={14} className='text-warning-500' />}
            </div>
            <div className='text-[12px] text-clear-600 ml-6 mt-0.5'>{strategy.description}</div>
          </div>
        ))}
      </div>

      <div className='flex items-center justify-end gap-2 mt-6'>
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

export const GitDivergedModal = (props: GitDivergedModalProps) => {
  const { isOpen, onClose, gitModel, onResolved } = props;

  return (
    <Modal hideCloseButton backdrop='transparent' isOpen={isOpen} onClose={onClose}>
      <ModalContent className='w-[420px] max-w-[auto] popover px-5 py-6'>
        {isOpen && (
          <GitDivergedContent gitModel={gitModel} onClose={onClose} onResolved={onResolved} />
        )}
      </ModalContent>
    </Modal>
  );
};
