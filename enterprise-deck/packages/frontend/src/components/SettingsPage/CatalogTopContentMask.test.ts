import { describe, expect, it } from 'vitest';
import {
  applyCatalogTopContentMask,
  CATALOG_TOP_CONTENT_MASK,
  getCatalogTopContentMaskStyle,
} from './CatalogTopContentMask';

describe('CatalogTopContentMask', () => {
  it('returns no mask at the scroll origin and the shared mask after scrolling', () => {
    expect(getCatalogTopContentMaskStyle(false)).toEqual({});
    expect(getCatalogTopContentMaskStyle(true)).toEqual({
      WebkitMaskImage: CATALOG_TOP_CONTENT_MASK,
      maskImage: CATALOG_TOP_CONTENT_MASK,
    });
  });

  it('applies and removes the shared mask on an OverlayScroll viewport', () => {
    const viewport = document.createElement('div');

    applyCatalogTopContentMask(viewport, true);
    expect(viewport.style.maskImage).toBe(CATALOG_TOP_CONTENT_MASK);

    applyCatalogTopContentMask(viewport, false);
    expect(viewport.style.maskImage).toBe('');
  });
});
