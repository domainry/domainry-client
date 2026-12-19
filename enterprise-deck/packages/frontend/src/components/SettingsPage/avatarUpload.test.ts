import { describe, expect, it, vi } from 'vitest';
import {
  convertAvatarFileToBase64,
  GIF_AVATAR_MAX_BYTES,
  GIF_AVATAR_TOO_LARGE_ERROR,
  isGifAvatarMimeType,
  isGifAvatarTooLarge,
} from './avatarUpload';

describe('avatarUpload', () => {
  it('preserves original GIF data URLs', async () => {
    const readAsDataUrl = vi.fn().mockResolvedValue('data:image/gif;base64,R0lGODlhAQABAIAAAAUEBA==');
    const compressToWebp = vi.fn();

    const result = await convertAvatarFileToBase64(
      new File(['gif'], 'avatar.gif', { type: 'image/gif' }),
      { readAsDataUrl, compressToWebp },
    );

    expect(result).toBe('data:image/gif;base64,R0lGODlhAQABAIAAAAUEBA==');
    expect(compressToWebp).not.toHaveBeenCalled();
  });

  it('compresses non-GIF avatar uploads', async () => {
    const readAsDataUrl = vi.fn().mockResolvedValue('data:image/png;base64,AAAA');
    const compressToWebp = vi.fn().mockResolvedValue('data:image/webp;base64,BBBB');

    const result = await convertAvatarFileToBase64(
      new File(['png'], 'avatar.png', { type: 'image/png' }),
      { readAsDataUrl, compressToWebp },
    );

    expect(result).toBe('data:image/webp;base64,BBBB');
    expect(compressToWebp).toHaveBeenCalledWith('data:image/png;base64,AAAA');
  });

  it('rejects GIF uploads larger than 2MB', async () => {
    const file = new File(['gif'], 'avatar.gif', { type: 'image/gif' });
    Object.defineProperty(file, 'size', { value: GIF_AVATAR_MAX_BYTES + 1 });

    await expect(
      convertAvatarFileToBase64(file, {
        readAsDataUrl: vi.fn(),
        compressToWebp: vi.fn(),
      }),
    ).rejects.toThrow(GIF_AVATAR_TOO_LARGE_ERROR);
  });

  it('detects GIF MIME types case-insensitively', () => {
    expect(isGifAvatarMimeType('IMAGE/GIF')).toBe(true);
    expect(isGifAvatarMimeType('image/png')).toBe(false);
    expect(isGifAvatarMimeType(undefined)).toBe(false);
  });

  it('detects GIF size limit overflow', () => {
    expect(isGifAvatarTooLarge(GIF_AVATAR_MAX_BYTES)).toBe(false);
    expect(isGifAvatarTooLarge(GIF_AVATAR_MAX_BYTES + 1)).toBe(true);
  });
});
