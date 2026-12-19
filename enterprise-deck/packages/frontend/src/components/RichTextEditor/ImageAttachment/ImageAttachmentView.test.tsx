import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageAttachmentController } from './ImageAttachmentController';
import { ImageAttachmentView } from './ImageAttachmentView';

vi.mock('@verdent/design', () => ({
  ScrollShadow: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('../../Motion', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  Motion: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('./ImagePreviewModal', () => ({
  ImagePreviewModal: () => null,
}));

vi.mock('./createThumbnail', () => ({
  createThumbnailBlob: vi.fn(async () => null),
}));

vi.mock('@/services/ServiceBridge', () => ({
  isWebMode: () => false,
}));

describe('ImageAttachmentView', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:restored-image'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it('retries an image after its restored blob URL replaces a failed fallback URL', async () => {
    const controller = new ImageAttachmentController();
    controller.setImages([
      {
        id: 'image-1',
        name: 'image.png',
        urlPath: '/tmp/image.png',
        size: 4,
        type: 'image/png',
      },
    ]);

    await act(async () => {
      root.render(<ImageAttachmentView controller={controller} readonly />);
    });

    const fallbackImage = container.querySelector('img');
    expect(fallbackImage?.getAttribute('src')).toBe('verdent-preview:///tmp/image.png');
    act(() => {
      fallbackImage?.dispatchEvent(new Event('error'));
    });
    expect(container.querySelector('img')).toBeNull();

    await act(async () => {
      controller.setImages([
        {
          ...controller.attachedImages[0],
          file: new File([new Uint8Array([1, 2, 3, 4])], 'image.png', {
            type: 'image/png',
          }),
        },
      ]);
    });

    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:restored-image');
  });
});
