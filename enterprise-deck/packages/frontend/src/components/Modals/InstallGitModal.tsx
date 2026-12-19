import { Button } from '@verdent/design';
import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { observer } from 'mobx-react-lite';
import React, { useEffect } from 'react';

import { ToastWarningColorIcon } from '../../generated/icons';
import { useGitInstall } from '../../hooks/useGitInstall';
import { logGitInstall } from '../../hooks/logGitInstall';
import { appViewModel } from '../AppViewModel';
import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../ElectronModal';
import { toastController } from '../Toast';

export const InstallGitModal: React.FC = observer(() => {
  useLingui();
  const {
    installState,
    failureInfo,
    runDiagnostics,
    stopPolling,
    checkGitAndClose,
    handleInstall,
    handleCancel,
    handleViewMore,
    handleRetry,
    handleManualInstall,
    startPolling,
  } = useGitInstall({
    onSuccess: () => appViewModel.hideInstallGitModal(),
    showSuccessToast: true,
  });

  useEffect(() => {
    if (appViewModel.installGitModalOpen) {
      logGitInstall({ page: 'home', target: 'git_install' });
      runDiagnostics();
    } else {
      stopPolling();
    }
  }, [appViewModel.installGitModalOpen, stopPolling, runDiagnostics]);

  const handleClose = () => {
    if (installState === 'waiting-user' || installState === 'installing') {
      stopPolling();
    }
    appViewModel.hideInstallGitModal();
  };

  const handleFinished = async () => {
    stopPolling();
    const found = await checkGitAndClose();
    if (!found) {
      toastController.info({ title: t`Git not detected yet. Please complete the installation.` });
      startPolling();
    }
  };

  const handleRefresh = async () => {
    await runDiagnostics();
  };

  const isLoading = installState === 'diagnosing';
  const isInstalling = installState === 'installing';
  const isWaiting = installState === 'waiting-user' || installState === 'checking';
  const isFailed = installState === 'failed';

  return (
    <Modal
      backdrop='blur'
      isOpen={appViewModel.installGitModalOpen}
      onClose={handleClose}
      isDismissable={!isWaiting && !isInstalling}
    >
      <ModalContent className='w-[400px] max-w-[auto] popover p-6'>
        <div className='relative'>
          <div className='flex justify-center mb-4'>
            <ToastWarningColorIcon size={40} />
          </div>

          <div className='text-base font-semibold text-clear-800 text-center'>
            {isFailed ? failureInfo?.title : <Trans>You need to set up Git first</Trans>}
          </div>

          {isFailed && failureInfo ? (
            <div className='mt-4'>
              <div className='text-[13px] leading-[20px] text-clear-700 text-center'>
                {failureInfo.description}
              </div>
              <div className='mt-6 flex gap-3'>
                <Button
                  size='md'
                  variant='solid'
                  className='flex-1 h-10 rounded-lg bg-clear-900 text-clear-reverse-800 text-[14px] font-medium'
                  onPress={handleRetry}
                >
                  <Trans>Try Again</Trans>
                </Button>
                <Button
                  size='md'
                  variant='bordered'
                  className='flex-1 h-10 rounded-lg text-[14px]'
                  onPress={handleManualInstall}
                >
                  <Trans>Manual Install</Trans>
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className='mt-4 text-[13px] leading-[20px] text-clear-700'>
                <div className='mb-2'>
                  <Trans>Why You Need Git ?</Trans>
                </div>
                <div className='space-y-1'>
                  <div>
                    <Trans>1. Visualize, compare, and revert code changes.</Trans>
                  </div>
                  <div>
                    <Trans>2. Parallel development across multiple Workspaces.</Trans>
                  </div>
                  <div>
                    <Trans>3. Reliable version control and safe rollback.</Trans>
                  </div>
                  <div>
                    <Trans>4. Smooth collaboration and code synchronization.</Trans>
                  </div>
                </div>
                <button
                  className='mt-2 text-clear-700 hover:text-clear-900 flex items-center gap-1 cursor-pointer'
                  onClick={handleViewMore}
                >
                  <Trans>View more</Trans>
                  <span>{'>'}</span>
                </button>
              </div>

              {isLoading ? (
                <div className='mt-6 text-center text-[13px] text-clear-600'>
                  <Trans>Diagnosing system…</Trans>
                </div>
              ) : isInstalling ? (
                <div className='mt-6'>
                  <div className='h-1.5 bg-clear-200 rounded-full overflow-hidden'>
                    <div className='h-full bg-green-500 rounded-full animate-pulse w-full' />
                  </div>
                  <div className='mt-3 text-[13px] text-clear-600'>
                    <Trans>Installing Git…</Trans>
                  </div>
                  <div className='mt-4'>
                    <Button
                      size='md'
                      variant='bordered'
                      className='w-full h-10 rounded-lg text-[14px]'
                      onPress={handleCancel}
                    >
                      <Trans>Cancel</Trans>
                    </Button>
                  </div>
                </div>
              ) : isWaiting ? (
                <div className='mt-6'>
                  <div className='h-1.5 bg-clear-200 rounded-full overflow-hidden'>
                    <div className='h-full bg-green-500 rounded-full animate-pulse w-full' />
                  </div>
                  <div className='mt-3 text-[13px] text-clear-600'>
                    <Trans>Download and run the installer, then click "I've finished" below.</Trans>
                  </div>
                  <div className='mt-4 flex gap-3'>
                    <Button
                      size='md'
                      variant='solid'
                      className='flex-1 h-10 rounded-lg bg-clear-900 text-clear-reverse-800 text-[14px] font-medium'
                      onPress={handleFinished}
                      isLoading={installState === 'checking'}
                    >
                      <Trans>I've finished</Trans>
                    </Button>
                    <Button
                      size='md'
                      variant='bordered'
                      className='h-10 rounded-lg text-[14px]'
                      onPress={handleCancel}
                    >
                      <Trans>Cancel</Trans>
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <Button
                    size='md'
                    variant='solid'
                    className='h-10 w-full mt-6 rounded-lg bg-clear-900 text-clear-reverse-800 text-[14px] font-medium'
                    onPress={() => {
                      logGitInstall({ page: 'home', target: 'install_git' });
                      handleInstall();
                    }}
                  >
                    <Trans>Install Git</Trans>
                  </Button>

                  <div className='mt-4 text-center text-[13px] text-clear-600'>
                    <Trans>I've installed Git manually</Trans>{' '}
                    <button
                      className='underline text-clear-700 hover:text-clear-900 cursor-pointer'
                      onClick={handleRefresh}
                    >
                      <Trans>Refresh</Trans>
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </ModalContent>
    </Modal>
  );
});
