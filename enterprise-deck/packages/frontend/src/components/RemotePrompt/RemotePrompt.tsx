import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Modal, ModalContent } from '@verdent/design';
import { useEffect, useMemo, useState } from 'react';

interface PromptState {
  title: string;
  type: 'text' | 'password';
  placeholder?: string;
  resolve: (value: string | undefined) => void;
}

export function RemotePrompt() {
  useLingui();
  const [promptState, setPromptState] = useState<PromptState | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  const handlers = useMemo(
    () => ({
      prompt: ({
        title,
        type = 'text' as const,
        placeholder,
      }: {
        title: string;
        type?: 'text' | 'password';
        placeholder?: string;
      }) =>
        new Promise<string | undefined>(resolve => {
          setInputValue('');
          setIsPasswordVisible(false);
          setPromptState({ title, type, placeholder, resolve });
        }),
    }),
    [],
  );

  useEffect(() => {
    window.rendererRPC?.registerHandlers(handlers);
  }, [handlers]);

  const handleSubmit = () => {
    if (promptState) {
      promptState.resolve(inputValue);
      setPromptState(null);
      setInputValue('');
      setIsPasswordVisible(false);
    }
  };

  const handleCancel = () => {
    if (promptState) {
      promptState.resolve(undefined);
      setPromptState(null);
      setInputValue('');
      setIsPasswordVisible(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    }
  };

  if (!promptState) return null;

  return (
    <Modal
      isOpen
      onClose={handleCancel}
      placement='center'
      backdrop='blur'
      size='sm'
      hideCloseButton
      classNames={{
        backdrop: 'z-[9999] bg-black/20 backdrop-blur-sm',
        wrapper: 'z-[9999]',
        base: 'z-[10000] backdrop-blur-[15px] bg-background-deck-overlay-modal-v2 border border-black-clear-6-v2 rounded-[6px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)] !p-0',
        body: 'p-0',
      }}
    >
      <ModalContent>
        <div className='flex flex-col gap-[20px] items-end pb-[16px] pt-[20px] px-[16px]'>
          <div className='flex flex-col gap-[12px] items-start w-full'>
            <p className='text-[14px] font-semibold leading-[22px] text-black-clear-85-v2 w-full'>
              {promptState.title}
            </p>
            <div className='flex flex-col gap-[8px] items-start w-full'>
              <div className='bg-background-feed-ai-background-v2 border border-black-clear-6-v2 flex h-[32px] items-center px-[8px] rounded-[4px] w-full gap-[4px]'>
                <input
                  autoFocus
                  type={promptState.type === 'password' && !isPasswordVisible ? 'password' : 'text'}
                  placeholder={promptState.placeholder ?? t`Enter your password`}
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className='flex-1 min-w-0 bg-transparent outline-none text-[12px] leading-[18px] text-black-clear-85-v2 placeholder:text-black-clear-25-v2'
                />
                {promptState.type === 'password' && (
                  <button
                    type='button'
                    onClick={() => setIsPasswordVisible(v => !v)}
                    className='shrink-0 focus:outline-none text-black-clear-25-v2 hover:text-black-clear-85-v2 transition-colors'
                  >
                    {isPasswordVisible ? (
                      <EyeSlashIcon className='h-[14px] w-[14px]' />
                    ) : (
                      <EyeIcon className='h-[14px] w-[14px]' />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className='flex gap-[7px] items-center'>
            <button
              type='button'
              onClick={handleCancel}
              className='bg-black-clear-6-v2 text-[13px] font-semibold leading-[20px] text-black-clear-85-v2 h-[32px] min-w-[60px] px-[16px] py-[6px] rounded-[4px] hover:opacity-80 transition-opacity cursor-pointer'
            >
              {t`Cancel`}
            </button>
            <button
              type='button'
              onClick={handleSubmit}
              className='bg-button-solid-main-v2 text-[13px] font-semibold leading-[20px] text-background-deck-overlay-modal-v2 h-[32px] min-w-[60px] px-[16px] py-[6px] rounded-[4px] hover:opacity-90 transition-opacity cursor-pointer'
            >
              {t`Confirm`}
            </button>
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
}
