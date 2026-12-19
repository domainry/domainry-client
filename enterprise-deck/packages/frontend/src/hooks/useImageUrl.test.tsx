import React, { act, useMemo } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  readFileBuffer: vi.fn(),
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    file: {
      readFileBuffer: mocks.readFileBuffer,
    },
  },
}));

vi.mock('@/services/ServiceBridge', () => ({
  isWebMode: () => false,
}));

import { useImageUrls } from './useImageUrl';

function UrlProbe({ url }: { url: string }) {
  const sources = useMemo(() => [{ url, mediaType: 'image/png' }], [url]);
  const urls = useImageUrls(sources);
  return <div data-url={urls[0] ?? ''} />;
}

describe('useImageUrls', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.readFileBuffer.mockReset();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('returns CDN URLs directly without reading them as local files', () => {
    act(() => {
      root.render(<UrlProbe url='https://cdn.test/template.png' />);
    });

    expect(container.querySelector('div')?.getAttribute('data-url')).toBe(
      'https://cdn.test/template.png',
    );
    expect(mocks.readFileBuffer).not.toHaveBeenCalled();
  });
});
