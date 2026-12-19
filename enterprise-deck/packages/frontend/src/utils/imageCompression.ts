// Lazy-load `browser-image-compression` (~80KB) only when an image is actually
// being compressed. Avoid pulling it into the first-paint chunk.
let imageCompressionPromise: Promise<typeof import('browser-image-compression')> | null = null;
const loadImageCompression = (): Promise<typeof import('browser-image-compression')> => {
  if (!imageCompressionPromise) {
    imageCompressionPromise = import('browser-image-compression');
  }
  return imageCompressionPromise;
};

const MAX_SIZE_MB = 5;
const MAX_WIDTH_OR_HEIGHT = 2000;

export type CompressProgress = (percent: number) => void;

export async function compressImage(
  file: File,
  skipGif = false,
  onProgress?: CompressProgress,
  signal?: AbortSignal,
): Promise<File> {
  // Skip compression for GIF files to preserve animation
  // browser-image-compression converts GIF to PNG, which loses animation
  if (skipGif && file.type === 'image/gif') {
    onProgress?.(100);
    return file;
  }

  const options = {
    maxSizeMB: MAX_SIZE_MB,
    maxWidthOrHeight: MAX_WIDTH_OR_HEIGHT,
    useWebWorker: true,
    onProgress,
    signal,
  };

  const { default: imageCompression } = await loadImageCompression();
  const compressedBlob = await imageCompression(file, options);
  return new File([compressedBlob], file.name, { type: compressedBlob.type });
}
