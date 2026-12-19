import { normalizePathForComparison } from '../../utils/filePath';

export interface SearchTreeOverlay {
  visiblePaths: Set<string>;
  ancestorPaths: Set<string>;
  openPaths: string[];
}

export function createSearchTreeOverlay(paths: string[]): SearchTreeOverlay {
  const visiblePaths = new Set<string>();
  const ancestorPaths = new Set<string>();
  const openPaths = new Set<string>();

  for (const path of paths) {
    let current = path.replace(/\/+$/, '');
    if (!current) continue;

    visiblePaths.add(normalizePathForComparison(current));
    while (current.includes('/')) {
      const parent = current.slice(0, current.lastIndexOf('/'));
      const normalizedParent = normalizePathForComparison(parent);
      if (!parent || visiblePaths.has(normalizedParent)) break;
      visiblePaths.add(normalizedParent);
      ancestorPaths.add(normalizedParent);
      openPaths.add(parent);
      current = parent;
    }
  }

  return { visiblePaths, ancestorPaths, openPaths: Array.from(openPaths) };
}
