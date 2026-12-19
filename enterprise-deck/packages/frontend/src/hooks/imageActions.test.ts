import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isWebMode: vi.fn(() => true),
  readFileBuffer: vi.fn(),
  saveBase64ToFile: vi.fn(),
  showSaveDialog: vi.fn(),
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    file: {
      readFileBuffer: mocks.readFileBuffer,
      saveBase64ToFile: mocks.saveBase64ToFile,
    },
    client: {
      showSaveDialog: mocks.showSaveDialog,
    },
  },
}));

vi.mock('@/services/ServiceBridge', () => ({
  isWebMode: mocks.isWebMode,
}));

import { copyImage, saveImage } from './imageActions';

describe('imageActions CDN URLs', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mocks.isWebMode.mockReturnValue(true);
    mocks.readFileBuffer.mockReset();
    mocks.saveBase64ToFile.mockReset();
    mocks.showSaveDialog.mockReset();
    vi.stubGlobal('fetch', vi.fn());
    vi.stubGlobal('ClipboardItem', class ClipboardItem {});
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:cdn-image'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: vi.fn() },
    });
  });

  it('falls back to the MIME extension for extensionless CDN URLs', async () => {
    mocks.isWebMode.mockReturnValue(false);
    mocks.showSaveDialog.mockResolvedValue({ canceled: true });

    await saveImage({ url: 'https://cdn.example.com/assets/image', mediaType: 'image/png' });

    expect(mocks.showSaveDialog).toHaveBeenCalledWith({
      defaultPath: 'image.png',
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    });
  });

  it('does not propagate network failures while copying CDN images', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(copyImage({ url: 'https://cdn.test/image.png' })).resolves.toBeUndefined();
    expect(navigator.clipboard.write).not.toHaveBeenCalled();
  });
});
