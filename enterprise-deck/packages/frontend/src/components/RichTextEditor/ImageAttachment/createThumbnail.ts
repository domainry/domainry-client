// Generate a small thumbnail Blob from a File using createImageBitmap +
// OffscreenCanvas when available so decoding/resizing happens off the main
// thread. Falls back to returning the original File when the browser does not
// support the required APIs (e.g. some test environments) or when the source
// type cannot be decoded by the bitmap pipeline (e.g. SVG / animated GIF where
// we prefer to keep the original).
const NON_BITMAP_TYPES = new Set(['image/svg+xml', 'image/gif']);

export async function createThumbnailBlob(
  file: File,
  size = 192,
): Promise<Blob | null> {
  // Non-image attachments (e.g. mp4) have no bitmap the canvas pipeline can
  // decode; the view renders them with a dedicated element instead.
  if (!file.type.startsWith('image/')) return null;
  if (NON_BITMAP_TYPES.has(file.type)) return null;
  if (typeof createImageBitmap !== 'function') return null;
  if (typeof OffscreenCanvas === 'undefined') return null;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    // webp keeps the thumbnail tiny while staying broadly supported in
    // Electron / modern browsers.
    return await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
  } catch {
    return null;
  }
}
