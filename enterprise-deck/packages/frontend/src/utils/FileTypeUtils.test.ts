import { describe, expect, it } from 'vitest';
import { detectImageFile, detectImageSignature, isImageFile } from './FileTypeUtils';

describe('FileTypeUtils image detection', () => {
  it('uses MIME type when available', () => {
    const file = new File(['data'], 'image-without-extension', { type: 'image/png' });

    expect(isImageFile(file)).toBe(true);
  });

  it('detects extensionless PNG files by magic bytes when MIME type is empty', async () => {
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])], 'image-blob', { type: '' });

    await expect(detectImageFile(file)).resolves.toBe(true);
  });

  it('does not classify extensionless text files as images', async () => {
    const file = new File(['hello world'], 'text-blob', { type: '' });

    await expect(detectImageFile(file)).resolves.toBe(false);
  });

  it('detects WebP signatures that need 12 bytes', () => {
    const signature = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

    expect(detectImageSignature(signature)).toBe(true);
  });
});
