import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ImageIcon } from '@verdent/design/icons';
import { useState } from 'react';

import { ImagePreviewModal } from '../RichTextEditor/ImageAttachment/ImagePreviewModal';

interface LineGuideScreenshotProps {
  name: string;
  src: string;
}

interface LineGuideScreenshotButtonProps {
  ariaLabel: string;
  label?: string;
  onPress: () => void;
}

export function LineGuideScreenshotButton({
  ariaLabel,
  label,
  onPress,
}: LineGuideScreenshotButtonProps) {
  return (
    <button
      type='button'
      className={`ml-2 inline-flex h-[18px] flex-none items-center justify-center overflow-hidden rounded-[4px] bg-transparent align-middle text-[12px] leading-[18px] text-black-clear-55-v2 transition-opacity hover:opacity-80 ${label ? 'gap-1' : 'w-[18px]'}`}
      onClick={onPress}
      aria-label={ariaLabel}
    >
      <ImageIcon size={14} className='text-black-clear-55-v2' aria-hidden='true' />
      {label ? <span>{label}</span> : null}
    </button>
  );
}

export function LineGuideScreenshot({ name, src }: LineGuideScreenshotProps) {
  useLingui();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  return (
    <>
      <LineGuideScreenshotButton
        ariaLabel={t`Preview ${name}`}
        onPress={() => setIsPreviewOpen(true)}
      />
      {isPreviewOpen ? (
        <ImagePreviewModal
          isOpen
          onClose={() => setIsPreviewOpen(false)}
          images={[{ id: name, name, objectUrl: src }]}
          initialImageId={name}
        />
      ) : null}
    </>
  );
}
