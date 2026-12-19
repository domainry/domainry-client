import { describe, expect, it } from 'vitest';
import { buildHtmlSnapshotDataUrl } from './HtmlSnapshotPreviewPane';

function decodeDataUrl(dataUrl: string): string {
  return decodeURIComponent(dataUrl.slice(dataUrl.indexOf(',') + 1));
}

describe('buildHtmlSnapshotDataUrl', () => {
  it('renders the supplied HTML snapshot', () => {
    const html = '<!doctype html><html><body>Modified snapshot</body></html>';

    expect(decodeDataUrl(buildHtmlSnapshotDataUrl(html))).toBe(html);
  });

  it('adds a base URL so relative assets resolve beside the source file', () => {
    const dataUrl = buildHtmlSnapshotDataUrl(
      '<html><head><title>Preview</title></head><body><img src="asset.png"></body></html>',
      'file:///workspace/pages/index.html',
    );

    expect(decodeDataUrl(dataUrl)).toContain(
      '<head><base href="file:///workspace/pages/"><title>Preview</title>',
    );
  });
});
