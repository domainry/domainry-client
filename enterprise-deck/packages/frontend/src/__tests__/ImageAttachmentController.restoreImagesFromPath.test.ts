import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getImageFilesFromPaths:
    vi.fn<(projectId: number, paths: string[]) => Promise<Array<{ buffer: unknown }>>>(),
  cloudGetImageFilesFromPaths:
    vi.fn<(projectId: number, paths: string[]) => Promise<Array<{ buffer: unknown }>>>(),
  warn: vi.fn(),
  error: vi.fn(),
  compressImage: vi.fn(),
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    sessions: {
      getImageFilesFromPaths: mocks.getImageFilesFromPaths,
    },
  },
}));

vi.mock('../models/AppController', () => ({
  appController: {
    activeProject: undefined,
    projectByIdMap: new Map(),
  },
}));

vi.mock('../components/Toast', () => ({
  toastController: {
    warn: mocks.warn,
    error: mocks.error,
  },
}));

vi.mock('../utils/imageCompression', () => ({
  compressImage: mocks.compressImage,
}));

import {
  ImageAttachmentController,
  type AttachedImage,
} from '../components/RichTextEditor/ImageAttachment/ImageAttachmentController';

function makeImages(): AttachedImage[] {
  return [
    {
      id: 'img-1',
      name: 'image.png',
      urlPath: '/tmp/image.png',
      file: undefined,
      size: 3,
      type: 'image/png',
    },
  ];
}

describe('ImageAttachmentController.restoreImagesFromPath', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.compressImage.mockImplementation(async (file: File) => file);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('uses an explicit projectId instead of relying on global activeProject', async () => {
    mocks.getImageFilesFromPaths.mockResolvedValue([
      {
        buffer: new Uint8Array([1, 2, 3]).buffer,
      },
    ]);
    const controller = new ImageAttachmentController();

    await Reflect.apply(controller.restoreImagesFromPath.bind(controller), controller, [
      makeImages(),
      42,
    ]);

    expect(mocks.getImageFilesFromPaths).toHaveBeenCalledWith(42, ['/tmp/image.png']);
    expect(consoleErrorSpy).not.toHaveBeenCalledWith('No active project');
    expect(controller.canUseLocalPathPreview).toBe(true);
  });

  it('uses the injected project transport instead of local IPC', async () => {
    mocks.cloudGetImageFilesFromPaths.mockResolvedValue([
      {
        buffer: new Uint8Array([1, 2, 3]).buffer,
      },
    ]);
    const controller = new ImageAttachmentController({
      restoreTransport: {
        sessions: {
          getImageFilesFromPaths: mocks.cloudGetImageFilesFromPaths,
        },
      },
    });

    await controller.restoreImagesFromPath(makeImages(), 42);

    expect(mocks.cloudGetImageFilesFromPaths).toHaveBeenCalledWith(42, ['/tmp/image.png']);
    expect(mocks.getImageFilesFromPaths).not.toHaveBeenCalled();
    expect(controller.attachedImages[0].file).toBeInstanceOf(File);
    expect(controller.canUseLocalPathPreview).toBe(false);
  });

  it('resets loading when no project context can be resolved', async () => {
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages());

    expect(controller.loading).toBe(false);
  });

  it('Test_restoreImagesFromPath_webSuperjsonBufferShape_createsValidFile', async () => {
    const data = [0x89, 0x50, 0x4e, 0x47];
    mocks.getImageFilesFromPaths.mockResolvedValue([{ buffer: { type: 'Buffer', data } }]);
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages(), 42);

    const [image] = controller.attachedImages;
    expect(image.file).toBeInstanceOf(File);
    expect(image.file?.size).toBe(data.length);
    expect(image.file?.type).toBe('image/png');
  });

  it('Test_restoreImagesFromPath_webBase64String_createsValidFile', async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const base64 = Buffer.from(bytes).toString('base64');
    mocks.getImageFilesFromPaths.mockResolvedValue([{ buffer: base64 }]);
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages(), 42);

    const [image] = controller.attachedImages;
    expect(image.file).toBeInstanceOf(File);
    expect(image.file?.size).toBe(bytes.byteLength);
    expect(image.file?.type).toBe('image/png');
  });

  it('Test_restoreImagesFromPath_uint8ArrayBufferShape_createsValidFile', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    mocks.getImageFilesFromPaths.mockResolvedValue([{ buffer: bytes }]);
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages(), 42);

    const [image] = controller.attachedImages;
    expect(image.file).toBeInstanceOf(File);
    expect(image.file?.size).toBe(bytes.byteLength);
  });

  it('Test_restoreImagesFromPath_invalidBufferShape_keepsFileUndefined', async () => {
    mocks.getImageFilesFromPaths.mockResolvedValue([{ buffer: { foo: 'bar' } }]);
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages(), 42);

    expect(controller.attachedImages[0].file).toBeUndefined();
  });

  it('Test_restoreImagesFromPath_arrayWithNonNumberElement_keepsFileUndefined', async () => {
    mocks.getImageFilesFromPaths.mockResolvedValue([{ buffer: [0x89, 'bad', 0x4e] }]);
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages(), 42);

    expect(controller.attachedImages[0].file).toBeUndefined();
  });

  it('Test_restoreImagesFromPath_arrayWithOutOfRangeElement_keepsFileUndefined', async () => {
    mocks.getImageFilesFromPaths.mockResolvedValue([{ buffer: [0x89, 999, 0x4e] }]);
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages(), 42);

    expect(controller.attachedImages[0].file).toBeUndefined();
  });

  it('Test_restoreImagesFromPath_bufferShapeWithNonNumberData_keepsFileUndefined', async () => {
    mocks.getImageFilesFromPaths.mockResolvedValue([
      { buffer: { type: 'Buffer', data: [0x89, null, 0x4e] } },
    ]);
    const controller = new ImageAttachmentController();

    await controller.restoreImagesFromPath(makeImages(), 42);

    expect(controller.attachedImages[0].file).toBeUndefined();
  });

  it('keeps restored in-flight image blocked and restarts compression', async () => {
    let resolveCompression: (file: File) => void = () => {};
    mocks.compressImage.mockReturnValue(new Promise<File>(resolve => {
      resolveCompression = resolve;
    }));
    const controller = new ImageAttachmentController();
    const file = new File([new Uint8Array([1, 2, 3])], 'large.png', { type: 'image/png' });

    await controller.handleFilesSelected([file]);
    const id = controller.attachedImages[0].id;
    expect(controller.compressionProgress.has(id)).toBe(true);

    controller.removeImage(id);
    expect(controller.compressionProgress.has(id)).toBe(false);

    expect(controller.restoreLastRemovedImage()).toBe(true);
    expect(controller.compressionProgress.has(id)).toBe(true);
    expect(mocks.compressImage).toHaveBeenCalledTimes(2);

    resolveCompression(file);
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.compressionProgress.has(id)).toBe(false);
  });

  it('does not restore an image after attachment undo is consumed once', () => {
    const controller = new ImageAttachmentController();
    controller.addImage({
      id: 'img-undo',
      name: 'image.png',
      urlPath: undefined,
      file: new File([new Uint8Array([1])], 'image.png', { type: 'image/png' }),
      size: 1,
      type: 'image/png',
    });

    controller.removeImage('img-undo');

    expect(controller.restoreLastRemovedImage()).toBe(true);
    expect(controller.restoreLastRemovedImage()).toBe(false);
  });
});
