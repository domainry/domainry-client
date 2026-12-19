import { describe, expect, it } from 'vitest';

import { buildTemplatePreviewUrl } from './templatePreviewUrl';

describe('buildTemplatePreviewUrl', () => {
  it('sets the template preview query parameter on absolute URLs', () => {
    expect(buildTemplatePreviewUrl('https://example.com/template?template_preview=0')).toBe(
      'https://example.com/template?template_preview=1',
    );
  });

  it('sets the template preview query parameter on fallback relative URLs', () => {
    expect(buildTemplatePreviewUrl('/template?foo=bar&template_preview=0#section')).toBe(
      '/template?foo=bar&template_preview=1#section',
    );
  });

  it('deduplicates template preview query parameters on fallback relative URLs', () => {
    expect(
      buildTemplatePreviewUrl('/template?template_preview=0&foo=bar&template_preview=2'),
    ).toBe('/template?template_preview=1&foo=bar');
  });
});
