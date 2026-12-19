import { describe, expect, it, vi } from 'vitest';
import { AttachmentUploadError, uploadAttachment } from './AttachmentUploadService';
const save = vi.hoisted(() => vi.fn());
vi.mock('../IPCService', () => ({ ipcService: { file: { saveBase64ToTemp: save } } }));
describe('local attachment cancellation', () => {
  it('does not save an already cancelled upload', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(uploadAttachment({ file: new Blob(['payload']), fileName: 'file.txt', signal: controller.signal })).rejects.toEqual(new AttachmentUploadError('Upload aborted'));
    expect(save).not.toHaveBeenCalled();
  });
});
