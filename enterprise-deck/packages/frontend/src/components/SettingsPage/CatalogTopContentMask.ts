import type { CSSProperties } from 'react';

export const CATALOG_TOP_CONTENT_MASK =
  'linear-gradient(to bottom, transparent 0, black 16px, black 100%)';

export function getCatalogTopContentMaskStyle(active: boolean): CSSProperties {
  return active
    ? {
        WebkitMaskImage: CATALOG_TOP_CONTENT_MASK,
        maskImage: CATALOG_TOP_CONTENT_MASK,
      }
    : {};
}

export function applyCatalogTopContentMask(
  element: HTMLElement,
  active: boolean,
): void {
  if (active) {
    element.style.maskImage = CATALOG_TOP_CONTENT_MASK;
    return;
  }

  element.style.removeProperty('mask-image');
}
