import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ImageIcon } from '@verdent/design/icons';
import React from 'react';

import ShinyText from '@/components/ShinyText';
import type { BaseToolProps } from '../../hooks/helpers';
import { ToolMediaFileList } from '../ToolMediaFileList';

const SAFE_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function imagePath(toolInput: unknown): string | undefined {
  if (!toolInput || typeof toolInput !== 'object' || Array.isArray(toolInput)) return undefined;
  const path = (toolInput as Record<string, unknown>).path;
  return typeof path === 'string' && path.trim() ? path : undefined;
}

const ViewImageTool: React.FC<BaseToolProps> = React.memo(({ tool }) => {
  useLingui();
  const path = imagePath(tool.toolInput);
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const images = (tool.toolResultImages ?? []).filter(image =>
    SAFE_IMAGE_MIME_TYPES.has(image.mimeType),
  );

  if (path) {
    return <ToolMediaFileList files={[{ path, loading: isLoading }]} />;
  }

  if (images.length > 0) {
    return (
      <ToolMediaFileList
        files={images.map((image, index) => ({
          base64: image.data,
          fileName: `viewed-image-${index + 1}.${image.mimeType === 'image/jpeg' ? 'jpg' : image.mimeType.split('/')[1] ?? 'png'}`,
          mimeType: image.mimeType,
        }))}
      />
    );
  }

  return (
    <div
      className='flex items-center gap-1 text-[14px] leading-5 text-black-clear-45-v2'
      style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}
    >
      <ImageIcon size={14} className='flex-none' />
      {isLoading ? <ShinyText>{t`Viewing image`}</ShinyText> : <span>{t`Viewed image`}</span>}
    </div>
  );
});

export default ViewImageTool;
