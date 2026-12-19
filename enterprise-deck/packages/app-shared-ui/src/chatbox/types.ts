import type { ConversationMessageMetadata, UsedPlanRule, UserMessageBody } from '@verdent/shared';

export type AttachedImage = {
  id: string;
  name: string;
  urlPath: string | undefined;
  file: File | undefined;
  size: number;
  type: string;
  pendingCompression?: boolean;
};

export type ChatboxSendSource = 'keyboard' | 'button' | 'queue' | 'steer' | 'suggestion';

export interface ChatboxSendSnapshot {
  metadata?: ConversationMessageMetadata | null;
  replyTo?: UserMessageBody['reply_to'];
  alsoSendToChat?: boolean;
}

export type ChatboxBeforeSendDecision = 'continue' | 'blocked';

export interface ChatboxSendData {
  message: UserMessageBody;
  attachedImages: AttachedImage[];
  planRules?: UsedPlanRule[];
  nonce?: string;
  timestamp?: number;
  metadata?: ConversationMessageMetadata | null;
  sendSnapshot?: ChatboxSendSnapshot | null;
}

export type AttachmentUploadStatus =
  | { phase: 'pending'; fileName: string; size: number; percent: 0 }
  | { phase: 'uploading'; fileName: string; size: number; percent: number; loaded: number }
  | { phase: 'done'; fileName: string; size: number; remotePath: string }
  | { phase: 'error'; fileName: string; size: number; message: string }
  | { phase: 'aborted'; fileName: string; size: number };

export type AttachmentUploadPhase = AttachmentUploadStatus['phase'];

export interface AttachmentUploadControllerLike {
  uploads: {
    get(uploadId: string): AttachmentUploadStatus | undefined;
  };
  cancelUpload(uploadId: string, editor: unknown): void;
}
