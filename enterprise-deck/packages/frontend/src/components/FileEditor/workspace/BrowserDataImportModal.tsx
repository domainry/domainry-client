import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Spinner } from '@verdent/design';
import { CookieIcon, GoogleColorIcon } from '@verdent/design/icons';
import { Button, Modal } from '@verdent/design/v2';
import { useCallback, useEffect, useState } from 'react';

import { ipcService } from '../../../services/IPCService';
import { toastController } from '../../Toast';
import { ToastSuccessIcon, ToastWarningIcon } from '../../Toast/icons';

const CHROME_WEB_STORE_URL =
  'https://chromewebstore.google.com/detail/nplbpcjbofpljicpjlkgghkdbeecnech';

interface BrowserDataImportModalProps {
  isOpen: boolean;
  webContentsId?: number;
  onClose: () => void;
}

export function BrowserDataImportModal({
  isOpen,
  webContentsId,
  onClose,
}: BrowserDataImportModalProps) {
  useLingui();
  const isWindows = navigator.userAgent.includes('Windows');
  const [isImporting, setIsImporting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isCheckingExtension, setIsCheckingExtension] = useState(true);
  const [isChromeExtensionInstalled, setIsChromeExtensionInstalled] = useState(false);

  const checkChromeExtension = useCallback(async () => {
    setIsCheckingExtension(true);
    let installed = false;
    try {
      installed = await ipcService.browser.isChromeCookieExtensionInstalled();
      setIsCheckingExtension(false);
      setIsChromeExtensionInstalled(installed);
    } catch {
      setIsCheckingExtension(false);
      setIsChromeExtensionInstalled(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !isWindows) return;
    void checkChromeExtension();
  }, [checkChromeExtension, isOpen, isWindows]);

  const handleStartExtensionInstall = async () => {
    try {
      await ipcService.file.openExternal(CHROME_WEB_STORE_URL);
    } catch (error) {
      toastController.error({
        title: t`Failed to open Chrome Web Store`,
        error,
      });
    }
  };

  const handleClose = async () => {
    if (isCancelling) return;
    if (isImporting) {
      setIsCancelling(true);
      try {
        await ipcService.browser.cancelChromeCookieImport();
      } finally {
        setIsCancelling(false);
      }
    }
    onClose();
  };

  const handleImport = async () => {
    setIsImporting(true);
    try {
      const result = await ipcService.browser.importData({ cookies: true, webContentsId });
      if (isWindows && result.cookiesImported > 0) setIsChromeExtensionInstalled(true);
      onClose();
      toastController.success({
        title: t`Import complete`,
        description: t`Your data is now available in the built-in browser`,
      });
    } catch (error) {
      if (isWindows) setIsChromeExtensionInstalled(false);
      toastController.error({
        title: t`Import failed`,
        error,
      });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => void handleClose()}
      isDismissable
      showCloseButton
      header={<Trans>Import from your browser</Trans>}
      footerContent={
        <div className='flex w-full items-center justify-end gap-3'>
          <Button
            variant='secondary'
            onPress={() => void handleClose()}
            isLoading={isCancelling}
          >
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant='brand'
            onPress={handleImport}
            isLoading={isImporting}
            isDisabled={isWindows && (isCheckingExtension || !isChromeExtensionInstalled)}
          >
            <Trans>Import</Trans>
          </Button>
        </div>
      }
      className='w-[480px] max-w-[calc(100vw-24px)]'
      classNames={{
        base: 'border-[0.5px] border-black-clear-10-v2',
        body: 'min-h-0 max-h-none overflow-visible pt-5',
        wrapper: 'items-center justify-center',
      }}
    >
      <div className='flex flex-col gap-5'>
        <div className='flex items-center gap-3'>
          <span className='shrink-0 text-[14px] leading-[22px] text-black-clear-85-v2'>
            <Trans>From</Trans>
          </span>
          <div className='flex h-[48px] min-w-0 flex-1 items-center gap-2 rounded-[12px] border border-black-clear-10-v2 px-3'>
            <GoogleColorIcon size={18} className='shrink-0' />
            <span className='shrink-0 text-[14px] leading-[22px] text-black-clear-85-v2'>
              Google Chrome
            </span>
            <span className='truncate text-[14px] leading-[22px] text-black-clear-45-v2'>
              <Trans>Your Chrome profile</Trans>
            </span>
          </div>
        </div>

        {isWindows ? (
          <div className='flex flex-col gap-3'>
            {isCheckingExtension ? (
              <div className='flex items-center gap-2 text-[14px] leading-[22px] text-black-clear-45-v2'>
                <Spinner size='sm' />
                <Trans>Checking…</Trans>
              </div>
            ) : isChromeExtensionInstalled ? (
              <div className='flex items-start gap-2 text-[14px] leading-[22px] text-black-clear-45-v2'>
                <ToastSuccessIcon className='mt-[3px] shrink-0' />
                <p>
                  <Trans>Check passed. Keep Google Chrome open, then click Import.</Trans>
                </p>
              </div>
            ) : (
              <div className='flex items-start gap-2 text-[14px] leading-[22px] text-black-clear-45-v2'>
                <ToastWarningIcon className='mt-[3px] shrink-0' />
                <p>
                  <Trans>Required Chrome extension is missing. Please install it to continue.</Trans>
                </p>
              </div>
            )}

            {!isChromeExtensionInstalled && (
              <div className='rounded-[12px] bg-black-clear-4-v2 px-4 py-3 text-[14px] leading-[22px] text-black-clear-65-v2'>
                <p><Trans>Install from the Chrome Web Store:</Trans></p>
                <ol className='mt-1 list-decimal space-y-1 pl-5 text-black-clear-45-v2'>
                  <li>
                    <button
                      type='button'
                      className='text-status-info-info-v2 underline underline-offset-2'
                      onClick={() => void handleStartExtensionInstall()}
                    >
                      <Trans>Open the Verdent Cookie Import store page.</Trans>
                    </button>
                  </li>
                  <li><Trans>Click Add to Chrome, then confirm Add extension.</Trans></li>
                  <li>
                    <Trans>Return to this window and wait for the extension to connect, or</Trans>{' '}
                    <button
                      type='button'
                      className='font-medium text-black-clear-65-v2 underline underline-offset-2'
                      onClick={() => void checkChromeExtension()}
                    >
                      <Trans>check again.</Trans>
                    </button>
                  </li>
                </ol>
              </div>
            )}
          </div>
        ) : (
          <p className='-mt-2 -mb-2 text-[14px] leading-[22px] text-black-clear-45-v2'>
            <Trans>Before importing, fully quit Google Chrome</Trans>
          </p>
        )}

        <div className='rounded-[12px] border border-black-clear-10-v2 px-4'>
          <div className='flex h-[48px] items-center gap-2'>
            <CookieIcon size={18} className='shrink-0 text-black-clear-65-v2' />
            <div className='flex-1 text-[14px] leading-[22px] text-black-clear-85-v2'>
              <Trans>Cookies</Trans>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
