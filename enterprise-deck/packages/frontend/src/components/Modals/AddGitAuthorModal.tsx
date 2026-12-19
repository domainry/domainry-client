import { Button, Checkbox, Input } from '@verdent/design';
import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { observer } from 'mobx-react-lite';
import React, { useState } from 'react';

import { ipcService } from '../../services/IPCService';
import { appViewModel } from '../AppViewModel';
import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../ElectronModal';
import { toastController } from '../Toast';

export const AddGitAuthorModal: React.FC = observer(() => {
  useLingui();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [isGlobal, setIsGlobal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isComposing, setIsComposing] = useState(false);

  const disabled = !name.trim() || !email.trim();

  const handleClose = () => {
    appViewModel.hideAddGitAuthorModal();
    setName('');
    setEmail('');
    setIsGlobal(false);
  };

  const handleSave = async () => {
    if (disabled || loading) return;

    setLoading(true);
    try {
      const { projectId, workingDir, onConfigured } = appViewModel.pendingGitContext || {};

      if (!projectId || !workingDir) {
        throw new Error(t`No active git context`);
      }

      const scope = isGlobal ? 'global' : 'local';
      await ipcService.git.setGitConfig(projectId, workingDir, name, email, scope);

      setName('');
      setEmail('');
      setIsGlobal(false);
      appViewModel.hideAddGitAuthorModal();

      if (onConfigured) {
        onConfigured();
      }
    } catch (error) {
      console.error('Failed to save git author info:', error);
      toastController.error({
        title: t`Failed to save git configuration`,
        description: error instanceof Error ? error.message : t`Something went wrong`,
      });
    } finally {
      setLoading(false);
    }
  };

  const renderLabel = (label: string) => {
    return (
      <div className='mb-2 text-[13px] font-normal leading-[20px] text-clear-800'>{label}</div>
    );
  };

  return (
    <Modal backdrop='blur' isOpen={appViewModel.addGitAuthorModalOpen} onClose={handleClose}>
      <ModalContent className='w-[320px] max-w-[auto] popover p-4'>
        <div className='relative'>
          <div className='text-sm font-[600] text-clear-800 text-center mt-2'>
            <Trans>Add Git author information</Trans>
          </div>

          <div className='text-[13px] leading-[20px] text-clear-700 mt-3'>
            <Trans>
              Git uses your name and email to identify you as the author of commits. It will appear
              in Git commits.
            </Trans>
          </div>

          <div className='mt-5'>
            {renderLabel(t`Name`)}
            <Input
              size='sm'
              placeholder={t`Your name`}
              autoFocus
              value={name}
              onValueChange={setName}
              onKeyDown={e => {
                if (e.key === 'Enter' && !isComposing) {
                  handleSave();
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  handleClose();
                }
              }}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              classNames={{
                inputWrapper:
                  'rounded w-full !ring-0 !ring-offset-0 bg-clear-50 border-clear-50 border-[1px] group-data-[hover]:bg-clear-100 group-data-[focus]:bg-clear-100',
                input: 'placeholder:text-clear-400 text-[14px]',
              }}
            />

            <div className='mt-4'></div>
            {renderLabel(t`Email`)}
            <Input
              size='sm'
              placeholder={t`Your email`}
              value={email}
              onValueChange={setEmail}
              onKeyDown={e => {
                if (e.key === 'Enter' && !isComposing) {
                  handleSave();
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  handleClose();
                }
              }}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              classNames={{
                inputWrapper:
                  'rounded w-full !ring-0 !ring-offset-0 bg-clear-50 border-clear-50 border-[1px] group-data-[hover]:bg-clear-100 group-data-[focus]:bg-clear-100',
                input: 'placeholder:text-clear-400 text-[14px]',
              }}
            />

            <div className='mt-4'>
              <Checkbox
                size='sm'
                isSelected={isGlobal}
                onValueChange={setIsGlobal}
                classNames={{
                  label: 'text-[13px] text-clear-700',
                }}
              >
                <Trans>Apply to all repositories (global)</Trans>
              </Checkbox>
            </div>

            <Button
              isDisabled={disabled || loading}
              size='md'
              variant='solid'
              className='h-8 w-full mt-6 rounded bg-clear-900 text-clear-reverse-800 text-[13px] leading-[20px]'
              onPress={handleSave}
              isLoading={loading}
            >
              <Trans>Save</Trans>
            </Button>
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
});
