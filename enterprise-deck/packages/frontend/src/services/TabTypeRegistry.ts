import type { EditorTab, TabTypeDescriptor } from '@verdent/shared';
import { PRESENTATION_PREVIEW_EXTENSIONS } from '@verdent/shared/utils';

class TabTypeRegistry {
  private descriptors: TabTypeDescriptor[] = [];

  register(descriptor: TabTypeDescriptor): void {
    const existingIndex = this.descriptors.findIndex(d => d.type === descriptor.type);
    if (existingIndex !== -1) {
      this.descriptors[existingIndex] = descriptor;
    } else {
      this.descriptors.push(descriptor);
    }
    this.descriptors.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }

  getTabTypeForFile(filePath: string): EditorTab['type'] {
    for (const descriptor of this.descriptors) {
      if (descriptor.canHandle(filePath)) {
        return descriptor.type;
      }
    }
    return 'file';
  }
}

export const tabTypeRegistry = new TabTypeRegistry();

tabTypeRegistry.register({
  type: 'pdf',
  canHandle: (filePath: string) => filePath.toLowerCase().endsWith('.pdf'),
  priority: 100,
});

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.ogv', '.mov', '.avi', '.mkv'];
const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a'];

tabTypeRegistry.register({
  type: 'media',
  canHandle: (filePath: string) => {
    const lower = filePath.toLowerCase();
    return (
      VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext)) ||
      AUDIO_EXTENSIONS.some(ext => lower.endsWith(ext))
    );
  },
  priority: 100,
});

const OFFICE_EXTENSIONS = [
  '.docx',
  '.xls',
  '.xlsx',
  ...PRESENTATION_PREVIEW_EXTENSIONS.map(extension => `.${extension}`),
];

tabTypeRegistry.register({
  type: 'office',
  canHandle: (filePath: string) => {
    const lower = filePath.toLowerCase();
    return OFFICE_EXTENSIONS.some(ext => lower.endsWith(ext));
  },
  priority: 100,
});

tabTypeRegistry.register({
  type: 'csv',
  canHandle: (filePath: string) => filePath.toLowerCase().endsWith('.csv'),
  priority: 100,
});
