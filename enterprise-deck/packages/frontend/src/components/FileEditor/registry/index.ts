import {
  changesTabDescriptor,
  diffTabDescriptor,
  fileTabDescriptor,
  markdownPreviewTabDescriptor,
  pdfTabDescriptor,
  planTabDescriptor,
} from './descriptors';
import { tabRegistry } from './TabRegistry';

export { tabRegistry, TabRegistry } from './TabRegistry';
export type { TabCapabilities, TabComponentProps, TabContext, TabDescriptor } from './types';

export function registerAllTabDescriptors(): void {
  try {
    tabRegistry.register(fileTabDescriptor);
    tabRegistry.register(pdfTabDescriptor);
    tabRegistry.register(diffTabDescriptor);
    tabRegistry.register(changesTabDescriptor);
    tabRegistry.register(markdownPreviewTabDescriptor);
    tabRegistry.register(planTabDescriptor);
  } catch (error) {
    console.error('Failed to register tab descriptors:', error);
    throw error;
  }
}
