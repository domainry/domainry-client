import { Trans } from '@lingui/react/macro';
import { IncreaseIcon, PenLineIcon } from '@verdent/design/icons';
import { Button, Modal } from '@verdent/design/v2';
import type { ChangeEventHandler, RefObject } from 'react';

import {
  PRESET_AVATAR_KEYS,
  PresetAvatar,
  type PresetAvatarKey,
} from '@/components/SettingsPage/PresetAvatar';

interface AvatarPickerModalProps {
  isOpen: boolean;
  pendingAvatarColor: PresetAvatarKey | 'custom';
  pendingCustomAvatar: string;
  saving: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onOpenChange: (open: boolean) => void;
  onAvatarSelect: (avatar: PresetAvatarKey | 'custom') => void;
  onFileUpload: ChangeEventHandler<HTMLInputElement>;
  onConfirm: () => void;
}

export function AvatarPickerModal({
  isOpen,
  pendingAvatarColor,
  pendingCustomAvatar,
  saving,
  fileInputRef,
  onOpenChange,
  onAvatarSelect,
  onFileUpload,
  onConfirm,
}: AvatarPickerModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => onOpenChange(false)}
      isDismissable={!saving}
      isKeyboardDismissDisabled={saving}
      showCloseButton
      header={<Trans>Change Avatar</Trans>}
      footerContent={
        <div className='flex w-full items-center justify-end gap-2'>
          <Button
            variant='secondary'
            size={32}
            onPress={() => onOpenChange(false)}
            isDisabled={saving}
          >
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant='primary'
            size={32}
            onPress={onConfirm}
            isLoading={saving}
            isDisabled={saving}
          >
            <Trans>Save</Trans>
          </Button>
        </div>
      }
      className='w-[400px] max-w-[calc(100vw-24px)]'
      classNames={{
        base: 'border-[0.5px] border-black-clear-10-v2',
        body: 'min-h-0 max-h-none overflow-visible pt-5',
        wrapper: 'z-[200000] items-center justify-center',
        backdrop: 'z-[200000]',
      }}
    >
      <div className='flex flex-col gap-4'>
        <div className='flex flex-col gap-3'>
          <span className='text-[13px] font-medium text-clear-700'>
            <Trans>Default avatar</Trans>
          </span>
          <div className='grid grid-cols-5 gap-3'>
            {PRESET_AVATAR_KEYS.map(color => (
              <button
                type='button'
                key={color}
                className={`size-12 cursor-pointer rounded-full bg-black-clear-4-v2 transition-all ${
                  pendingAvatarColor === color
                    ? 'ring-2 ring-black-clear-85-v2 ring-offset-2'
                    : 'hover:opacity-80'
                }`}
                onClick={() => onAvatarSelect(color)}
              >
                <PresetAvatar avatar={color} size={48} />
              </button>
            ))}
          </div>
        </div>
        <div className='flex flex-col gap-3'>
          <span className='text-[13px] font-medium text-clear-700'>
            <Trans>Upload custom avatar</Trans>
          </span>
          <div className='flex items-center gap-3'>
            {pendingCustomAvatar ? (
              <div className='flex flex-col items-center gap-1.5'>
                <button
                  type='button'
                  className={`size-12 cursor-pointer overflow-hidden rounded-full transition-all ${
                    pendingAvatarColor === 'custom'
                      ? 'ring-2 ring-black-clear-85-v2 ring-offset-2'
                      : 'hover:opacity-80'
                  }`}
                  onClick={() => onAvatarSelect('custom')}
                >
                  <img
                    src={pendingCustomAvatar}
                    alt='custom'
                    className='size-full object-cover'
                  />
                </button>
                <button
                  type='button'
                  className='flex cursor-pointer items-center gap-1 text-[11px] text-clear-500 transition-colors hover:text-clear-700'
                  onClick={() => fileInputRef.current?.click()}
                >
                  <PenLineIcon className='size-3' />
                  <span>
                    <Trans>Edit</Trans>
                  </span>
                </button>
              </div>
            ) : (
              <button
                type='button'
                className='flex size-12 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-clear-200 transition-colors hover:border-clear-400'
                onClick={() => fileInputRef.current?.click()}
              >
                <IncreaseIcon size={20} className='text-clear-400' />
              </button>
            )}
            <input
              ref={fileInputRef}
              type='file'
              accept='image/*'
              className='hidden'
              onChange={onFileUpload}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
