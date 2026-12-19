import type { FileChangeEvent, IPCEventType } from '@verdent/main/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModelEventSource } from '../../models/modelTransport';

const mocks = vi.hoisted(() => ({
  logTransportTrace: vi.fn(),
}));

vi.mock('@/components/Workbench/WorkbenchModel', () => ({
  getGlobalWorkbenchModel: () => undefined,
  workbenchModel: {},
}));

vi.mock('../BridgeService', () => ({
  bridgeService: { getPathForFile: vi.fn() },
}));

vi.mock('../transportDebug', () => ({
  logTransportTrace: mocks.logTransportTrace,
}));

import { EditorService } from './EditorService';
import { FileWatcherService } from './FileWatcherService';

class TestModelEventSource implements ModelEventSource {
  private fileChanged: ((data: FileChangeEvent) => void) | undefined;

  on<K extends keyof IPCEventType>(
    eventName: K,
    callback: (...args: Parameters<IPCEventType[K]>) => void,
  ): () => void {
    if (eventName === 'file:changed') {
      this.fileChanged = callback as (data: FileChangeEvent) => void;
    }
    return () => {
      if (eventName === 'file:changed') this.fileChanged = undefined;
    };
  }

  emitFileChanged(data: FileChangeEvent): void {
    this.fileChanged?.(data);
  }
}

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 100;
  naturalHeight = 80;

  set src(_value: string) {
    queueMicrotask(() => this.onload?.());
  }
}

describe('EditorService file preview caching', () => {
  beforeEach(() => {
    vi.stubGlobal('Image', FakeImage);
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:cached-image'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  it('keeps the workspace file transport for Cloud images', async () => {
    const localService = new EditorService({
      workspaceId: 'local-workspace',
      workingDir: '/local-project',
      projectId: 1,
    });
    const readFileBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(0));
    const cloudFileTransport = {
      ...localService.modelTransport.file,
      readFileBuffer,
    };
    const editorService = new EditorService({
      workspaceId: 'cloud-workspace',
      workingDir: '/workspace/cloud-project',
      projectId: 42,
      transport: {
        ...localService.modelTransport,
        file: cloudFileTransport,
      },
    });

    const input = await editorService.openImage(
      '/workspace/cloud-project/verdent-design/generated.png',
    );

    expect(input.filePath).toBe('verdent-design/generated.png');
    expect(input.fileTransport).toBe(cloudFileTransport);
    await input.fileTransport.readFileBuffer(
      input.projectId,
      `${input.workingDir}/${input.filePath}`,
    );
    expect(readFileBuffer).toHaveBeenCalledWith(
      42,
      '/workspace/cloud-project/verdent-design/generated.png',
    );
  });

  it('consolidates transport-backed preview tabs onto the current Cloud transport', async () => {
    const localService = new EditorService({
      workspaceId: 'local-workspace',
      workingDir: '/local-project',
      projectId: 1,
    });
    const staleReadFile = vi.fn().mockResolvedValue('stale');
    const staleFileTransport = {
      ...localService.modelTransport.file,
      readFile: staleReadFile,
    };
    const editorService = new EditorService({
      workspaceId: 'cloud-workspace',
      workingDir: '/workspace/cloud-project',
      projectId: 42,
      projectSource: 'cloud',
      transport: {
        ...localService.modelTransport,
        file: staleFileTransport,
      },
    });

    const staleCsvInput = await editorService.openCsv(
      '/workspace/cloud-project/random-data.csv',
    );
    const staleImageInput = await editorService.openImage(
      '/workspace/cloud-project/generated.png',
    );
    const staleOfficeInput = await editorService.openOffice(
      '/workspace/cloud-project/report.xlsx',
      'xlsx',
    );
    const readFile = vi.fn().mockResolvedValue('name,value\nalpha,1');
    const cloudFileTransport = {
      ...localService.modelTransport.file,
      readFile,
    };
    const currentService = new EditorService({
      workspaceId: 'cloud-workspace',
      workingDir: '/workspace/cloud-project',
      projectId: 42,
      projectSource: 'cloud',
      transport: {
        ...localService.modelTransport,
        file: cloudFileTransport,
      },
    });
    const currentGroup = currentService.getOrCreateGroup('default');
    const currentCsvInput = await currentService.openCsv(
      '/workspace/cloud-project/random-data.csv',
    );
    const currentImageInput = await currentService.openImage(
      '/workspace/cloud-project/generated.png',
    );
    const currentOfficeInput = await currentService.openOffice(
      '/workspace/cloud-project/report.xlsx',
      'xlsx',
    );
    await currentGroup.openEditor(staleCsvInput, { forceNewTab: true });
    await currentGroup.openEditor(staleImageInput, { forceNewTab: true });
    await currentGroup.openEditor(staleOfficeInput, { forceNewTab: true });

    const csvInput = await currentService.openCsv(
      '/workspace/cloud-project/random-data.csv',
    );
    const imageInput = await currentService.openImage(
      '/workspace/cloud-project/generated.png',
    );
    const officeInput = await currentService.openOffice(
      '/workspace/cloud-project/report.xlsx',
      'xlsx',
    );
    const reopenedCsvInput = await currentService.openCsv(
      '/workspace/cloud-project/random-data.csv',
    );

    expect(currentGroup.tabs).toHaveLength(3);
    expect(csvInput).toBe(currentCsvInput);
    expect(imageInput).toBe(currentImageInput);
    expect(officeInput).toBe(currentOfficeInput);
    expect(reopenedCsvInput).toBe(csvInput);
    expect(csvInput.fileTransport).toBe(cloudFileTransport);
    expect(imageInput.fileTransport).toBe(cloudFileTransport);
    expect(officeInput.fileTransport).toBe(cloudFileTransport);
    await csvInput.loadCsvResource('/workspace/cloud-project/random-data.csv');
    expect(readFile).toHaveBeenCalledWith(
      42,
      '/workspace/cloud-project/random-data.csv',
    );
    expect(staleReadFile).not.toHaveBeenCalled();
  });

  it('reuses input caches across tab mounts and invalidates previews after file changes', async () => {
    const localService = new EditorService({
      workspaceId: 'local-workspace',
      workingDir: '/local-project',
      projectId: 1,
    });
    const readFileBuffer = vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);
    const readFile = vi.fn().mockResolvedValue('name,value\nalpha,1');
    const eventSource = new TestModelEventSource();
    const editorService = new EditorService({
      workspaceId: 'cloud-workspace',
      workingDir: '/workspace/cloud-project',
      projectId: 42,
      projectSource: 'cloud',
      eventSource,
      transport: {
        ...localService.modelTransport,
        file: {
          ...localService.modelTransport.file,
          readFile,
          readFileBuffer,
        },
      },
    });
    const input = await editorService.openImage(
      '/workspace/cloud-project/verdent-design/generated.png',
    );
    const csvInput = await editorService.openCsv('/workspace/cloud-project/report.csv');
    const officeInput = await editorService.openOffice(
      '/workspace/cloud-project/report.docx',
      'docx',
    );
    const pdfInput = await editorService.openPdf('/workspace/cloud-project/report.pdf');
    const mediaInput = await editorService.openMedia(
      '/workspace/cloud-project/demo.mp4',
      'video',
    );
    const watcher = new FileWatcherService(editorService, 42);
    watcher.start();

    const firstResource = await input.loadImageResource(
      '/workspace/cloud-project/verdent-design/generated.png',
    );
    const remountedResource = await input.loadImageResource(
      '/workspace/cloud-project/verdent-design/generated.png',
    );
    const firstCsvResource = await csvInput.loadCsvResource('/workspace/cloud-project/report.csv');
    const remountedCsvResource = await csvInput.loadCsvResource('/workspace/cloud-project/report.csv');
    const firstOfficeResource = await officeInput.loadOfficeResource(
      '/workspace/cloud-project/report.docx',
    );
    const remountedOfficeResource = await officeInput.loadOfficeResource(
      '/workspace/cloud-project/report.docx',
    );

    expect(remountedResource).toBe(firstResource);
    expect(remountedCsvResource).toBe(firstCsvResource);
    expect(remountedOfficeResource).toBe(firstOfficeResource);
    expect(firstCsvResource?.value).toEqual([
      ['name', 'value'],
      ['alpha', '1'],
    ]);
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(readFileBuffer).toHaveBeenCalledTimes(2);

    eventSource.emitFileChanged({
      projectId: 42,
      workingPath: '/workspace/cloud-project',
      changes: [
        { type: 'change', relativePath: 'verdent-design/generated.png' },
        { type: 'change', relativePath: 'report.csv' },
        { type: 'change', relativePath: 'report.docx' },
        { type: 'change', relativePath: 'report.pdf' },
        { type: 'change', relativePath: 'demo.mp4' },
      ],
    });

    expect(input.cachedImageResource).toBeNull();
    expect(csvInput.cachedCsvResource).toBeNull();
    expect(officeInput.cachedOfficeResource).toBeNull();
    expect(pdfInput.previewRevision).toBe(1);
    expect(mediaInput.previewRevision).toBe(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cached-image');

    await input.loadImageResource('/workspace/cloud-project/verdent-design/generated.png');
    await csvInput.loadCsvResource('/workspace/cloud-project/report.csv');
    await officeInput.loadOfficeResource('/workspace/cloud-project/report.docx');
    expect(readFile).toHaveBeenCalledTimes(2);
    expect(readFileBuffer).toHaveBeenCalledTimes(4);

    watcher.dispose();
    input.dispose();
    csvInput.dispose();
    officeInput.dispose();
    pdfInput.dispose();
    mediaInput.dispose();
  });
});
