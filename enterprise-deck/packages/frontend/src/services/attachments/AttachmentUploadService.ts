import { ipcService } from '../IPCService';

export interface AttachmentUploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export interface AttachmentUploadResult {
  path: string;
}

export interface AttachmentUploadOptions {
  file: File | Blob;
  fileName: string;
  /** Identifies a chat-input upload so an explicit server-side cancel can remove its file. */
  uploadId?: string;
  /**
   * Project id. Required by the IPC fallback so the desktop main process
   * can forward the bytes through the SSH tunnel for remote projects.
   */
  projectId?: number;

  onProgress?: (progress: AttachmentUploadProgress) => void;
  signal?: AbortSignal;
}

export class AttachmentUploadError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AttachmentUploadError';
  }
}

export async function uploadAttachment(
  options: AttachmentUploadOptions,
): Promise<AttachmentUploadResult> {
  return uploadViaIpc(options);
}

async function uploadViaIpc(args: {
  file: File | Blob;
  fileName: string;
  projectId?: number;
  signal?: AbortSignal;
}): Promise<AttachmentUploadResult> {
  const { file, fileName, projectId, signal } = args;
  if (signal?.aborted) throw new AttachmentUploadError('Upload aborted');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read local file'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read local file'));
    reader.readAsDataURL(file);
  });
  if (signal?.aborted) throw new AttachmentUploadError('Upload aborted');
  const base64Data = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
  // Forward the original filename verbatim. The main-process FileServiceWrapper
  // now resolves a project-scoped uploads path and only appends `-N` on
  // collision, so the source name stays recognizable.
  const path = await ipcService.file.saveBase64ToTemp(base64Data, fileName, projectId);
  return { path };
}
