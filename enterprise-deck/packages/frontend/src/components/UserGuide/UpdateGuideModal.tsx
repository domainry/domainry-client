import { Trans } from '@lingui/react/macro';
import { Button, IconButton } from '@verdent/design';
import clsx from 'clsx';
import { XIcon } from 'lucide-react';
import React, { useState } from 'react';
import { ElectronModal as Modal, ElectronModalContent as ModalContent } from '../ElectronModal';
import { useTheme } from '../ThemeContext';
import { guideItems } from './guideItems';

export interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UpdateGuideModal: React.FC<UserGuideModalProps> = ({ isOpen, onClose }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { theme } = useTheme();

  const getImageSrc = (imageName: string) => {
    return `./guides/${imageName}-${theme}.png`;
  };

  const handleNext = () => {
    if (selectedIndex < guideItems.length - 1) {
      setSelectedIndex(selectedIndex + 1);
    } else {
      onClose?.();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      hideCloseButton
      isDismissable={false}
      classNames={{
        body: 'p-0',
        base: 'max-w-[900px] h-[560px] border-none',
      }}
    >
      <ModalContent>
        <div className='flex h-full border-[1px] border-clear-100'>
          {/* Left Sidebar */}
          <div className='px-[20px] py-[40px] flex flex-col w-[345px]'>
            <h2 className='pl-3 text-[20px] font-[600] text-clear-800 mb-1'>
              <Trans>Meet Verdent Workspaces</Trans>
            </h2>
            <p className='pl-3 text-clear-500 text-[13px] mb-[48px]'>
              <Trans>Built for parallel tasks, clean isolation, and seamless multitasking.</Trans>
            </p>

            <div className='flex-1 flex flex-col gap-2'>
              {guideItems.map((item, index) => (
                <div
                  key={item.title}
                  onClick={() => setSelectedIndex(index)}
                  className={clsx(
                    'flat-button hover:flat-button-hover-color p-3',
                    selectedIndex === index && 'flat-button-hover-color',
                  )}
                >
                  <div className={clsx('font-[600] mb-1 text-[14px] text-clear-800')}>
                    {item.title}
                  </div>
                  <p className='text-[12px] font-[400] text-clear-600'>{item.description}</p>
                </div>
              ))}
            </div>

            <div className='mt-8 ml-3'>
              <Button
                className='rounded-[4px] !bg-clear-800 text-clear-reverse-900 h-8 text-[14px] font-[600]'
                onPress={handleNext}
              >
                {selectedIndex < guideItems.length - 1 ? (
                  <Trans>Next</Trans>
                ) : (
                  <Trans>Start building</Trans>
                )}
              </Button>
            </div>
          </div>

          {/* Right Content */}
          <div className='flex-1 p-2'>
            <div
              className='w-full h-full rounded-[4px] overflow-hidden flex items-center justify-center'
              style={{
                backgroundImage: 'url(./guides/guide-bg.webp)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              <img
                className='w-full h-full object-cover'
                src={getImageSrc(guideItems[selectedIndex].imageName)}
                alt={guideItems[selectedIndex].title}
              />
            </div>
          </div>
        </div>
        <IconButton
          size={24}
          className='absolute top-4 right-4 bg-clear-reverse-600 data-[hover=true]:bg-clear-reverse-700'
          icon={<XIcon size={18} />}
          onPress={onClose}
        />
      </ModalContent>
    </Modal>
  );
};
