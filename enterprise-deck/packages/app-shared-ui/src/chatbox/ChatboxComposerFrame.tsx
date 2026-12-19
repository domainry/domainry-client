import type { ComponentProps } from 'react';
import { AttachmentUploadContext } from './AttachmentUploadContext';
import { ChatboxFrame } from './ChatboxFrame';
import type { AttachmentUploadControllerLike } from './types';

type ChatboxFrameProps = ComponentProps<typeof ChatboxFrame>;

export interface ChatboxComposerFrameProps extends ChatboxFrameProps {
  attachmentUploadController: AttachmentUploadControllerLike;
}

export function ChatboxComposerFrame({
  attachmentUploadController,
  ...frameProps
}: ChatboxComposerFrameProps) {
  return (
    <AttachmentUploadContext.Provider value={attachmentUploadController}>
      <ChatboxFrame {...frameProps} />
    </AttachmentUploadContext.Provider>
  );
}
