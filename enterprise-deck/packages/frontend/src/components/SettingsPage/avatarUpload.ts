const AVATAR_MAX_SIZE = 128;
const AVATAR_QUALITY = 0.8;
export const GIF_AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const GIF_AVATAR_TOO_LARGE_ERROR = 'GIF avatar must be 2MB or smaller';

export function isGifAvatarMimeType(mimeType: string | undefined): boolean {
  return mimeType?.trim().toLowerCase().startsWith('image/gif') ?? false;
}

export function isGifAvatarTooLarge(size: number): boolean {
  return size > GIF_AVATAR_MAX_BYTES;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrlToWebp(sourceDataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(AVATAR_MAX_SIZE / img.width, AVATAR_MAX_SIZE / img.height, 1);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/webp', AVATAR_QUALITY));
    };
    img.onerror = reject;
    img.src = sourceDataUrl;
  });
}

export async function convertAvatarFileToBase64(
  file: File,
  deps: {
    readAsDataUrl?: (input: File) => Promise<string>;
    compressToWebp?: (sourceDataUrl: string) => Promise<string>;
  } = {},
): Promise<string> {
  if (isGifAvatarMimeType(file.type) && isGifAvatarTooLarge(file.size)) {
    throw new Error(GIF_AVATAR_TOO_LARGE_ERROR);
  }

  const readAsDataUrl = deps.readAsDataUrl ?? readFileAsDataUrl;
  const compressToWebp = deps.compressToWebp ?? compressImageDataUrlToWebp;
  const sourceDataUrl = await readAsDataUrl(file);

  if (isGifAvatarMimeType(file.type)) {
    return sourceDataUrl;
  }

  return compressToWebp(sourceDataUrl);
}
