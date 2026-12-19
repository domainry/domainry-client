import type {
  ChangesEditorTab,
  DiffEditorTab,
  EditorTab,
  FileEditorTab,
  MarkdownPreviewTab,
  PdfViewerTab,
  PlanTab,
} from '@verdent/shared';
import type { TabCapabilities, TabComponentProps, TabContext, TabDescriptor } from './types';

// Type mapping for tab types to ensure type safety
export interface TabTypeMap {
  file: FileEditorTab;
  pdf: PdfViewerTab;
  diff: DiffEditorTab;
  changes: ChangesEditorTab;
  'markdown-preview': MarkdownPreviewTab;
  plan: PlanTab;
}

export class TabRegistry {
  private descriptors = new Map<string, TabDescriptor<any, any>>();

  register<TTab extends EditorTab, TParams>(descriptor: TabDescriptor<TTab, TParams>): void {
    this.descriptors.set(descriptor.type, descriptor);
  }

  get<TTab extends EditorTab>(type: string): TabDescriptor<TTab, unknown> | undefined {
    return this.descriptors.get(type);
  }

  getId(type: string, params: unknown): string {
    const descriptor = this.get(type);
    if (!descriptor) {
      throw new Error(`No descriptor registered for type: ${type}`);
    }
    return descriptor.getId(params);
  }

  /**
   * Type-safe createTab method with generic constraint
   * Returns the correct tab type based on the type parameter
   */
  async createTab<K extends keyof TabTypeMap>(
    type: K,
    params: unknown,
    ctx: TabContext,
  ): Promise<TabTypeMap[K]> {
    const descriptor = this.get(type);
    if (!descriptor) {
      throw new Error(`No descriptor registered for type: ${type}`);
    }
    return (await Promise.resolve(descriptor.create(params, ctx))) as TabTypeMap[K];
  }

  getCapabilities(type: string): TabCapabilities {
    const descriptor = this.get(type);
    if (!descriptor) {
      return {
        canSave: false,
        showFileIcon: false,
        canDrag: true,
      };
    }

    return {
      canSave: !!descriptor.save,
      canDrag: true,
      showFileIcon: false,
      ...descriptor.capabilities,
    };
  }

  getComponent(type: string): React.ComponentType<TabComponentProps<any>> | undefined {
    return this.get(type)?.Component;
  }

  has(type: string): boolean {
    return this.descriptors.has(type);
  }

  getAllTypes(): string[] {
    return Array.from(this.descriptors.keys());
  }
}

export const tabRegistry = new TabRegistry();
