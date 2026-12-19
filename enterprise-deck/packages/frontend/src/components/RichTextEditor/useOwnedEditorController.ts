import type { DependencyList } from 'react';
import { useEffectOwnedResource } from '@/hooks/useEffectOwnedResource';

import type { EditorController } from './EditorController';

export function useOwnedEditorController(
  createController: () => EditorController | undefined,
  dependencies: DependencyList,
): EditorController | undefined {
  return useEffectOwnedResource(
    createController,
    controller => controller.destroy(),
    dependencies,
  );
}
