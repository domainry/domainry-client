import { createContext, useContext } from 'react';
import type { AttachmentUploadControllerLike } from './types';

export const AttachmentUploadContext = createContext<AttachmentUploadControllerLike | null>(null);

export function useAttachmentUploadController(): AttachmentUploadControllerLike | null {
  return useContext(AttachmentUploadContext);
}
