import type { DependencyList } from 'react';
import { useEffectOwnedResource } from '@/hooks/useEffectOwnedResource';

import type { DiffSummaryViewModel } from './DiffSummaryViewModel';

export function useOwnedDiffSummaryViewModel(
  createViewModel: () => DiffSummaryViewModel,
  dependencies: DependencyList,
): DiffSummaryViewModel | undefined {
  return useEffectOwnedResource(
    createViewModel,
    viewModel => viewModel.dispose(),
    dependencies,
  );
}
