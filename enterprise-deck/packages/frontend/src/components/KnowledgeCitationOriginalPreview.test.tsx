import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import React, { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { KnowledgeCitationOriginalPreview, positionFilezOriginalPreview } from './KnowledgeCitationOriginalPreview';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(), mount: vi.fn(), unmount: vi.fn(),
}));
vi.mock('@verdent/design', () => ({ Spinner: () => null }));
vi.mock('@verdent/shared', () => ({ BROWSER_SESSION_PARTITION: 'preview-test' }));
vi.mock('@verdent/app-shared-ui/presentation', () => ({ PptxPreview: () => null }));
vi.mock('../models/EnterpriseIdentityModel', () => ({
  enterpriseIdentityModel: { state: { status: 'signed_in', origin: 'https://enterprise.test' } },
}));
vi.mock('../services/IPCService', () => ({
  ipcService: { enterpriseKnowledge: { previewOriginalCitation: mocks.fetch } },
}));
vi.mock('./KnowledgeCitationOfficePreview', () => ({
  KnowledgeCitationWordPreview: () => null, KnowledgeCitationSpreadsheetPreview: () => null,
}));
vi.mock('./KnowledgeCitationPdfPreview', () => ({
  KnowledgeCitationPdfPreview: ({ onReady }: { onReady(): void }) => {
    useEffect(() => { mocks.mount(); onReady(); return () => { mocks.unmount(); }; }, [onReady]);
    return <div data-testid='native-original' />;
  },
}));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('keeps an activated original mounted across scrolling and equivalent citation updates', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let notify!: IntersectionObserverCallback;
  let observer!: IntersectionObserver;
  class ViewportObserver implements IntersectionObserver {
    readonly root = null;
    readonly rootMargin = '';
    readonly thresholds = [0];
    constructor(callback: IntersectionObserverCallback) { notify = callback; observer = this; }
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  }
  vi.stubGlobal('IntersectionObserver', ViewportObserver);
  mocks.fetch.mockResolvedValue({ filename: 'original.pdf', contentType: 'application/pdf', contentBase64: 'JVBERg==' });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const context = { provider: 'filez' as const, docId: 'doc-one', spaceId: 'space-one', anchor: { page: 2 } };
  const render = (href = 'filez://ent/original.pdf?neid=1&nsid=1') => root.render(
    <I18nProvider i18n={i18n}>
      <KnowledgeCitationOriginalPreview href={href} title='original.pdf' page={2} landscape={false}
        context={{ ...context, anchor: { page: 2 } }} />
    </I18nProvider>,
  );
  try {
    await act(async () => { render(); });
    expect(mocks.fetch).not.toHaveBeenCalled();
    await act(async () => { notify([{ isIntersecting: true } as IntersectionObserverEntry], observer); });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.mount).toHaveBeenCalledTimes(1);
    await act(async () => {
      notify([{ isIntersecting: false } as IntersectionObserverEntry], observer);
      render();
    });
    await act(async () => { notify([{ isIntersecting: true } as IntersectionObserverEntry], observer); });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.mount).toHaveBeenCalledTimes(1);
    expect(mocks.unmount).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="native-original"]')).not.toBeNull();
    await act(async () => { render('filez://ent/other.pdf?neid=2&nsid=1'); });
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it('positions the actual Filez PDF viewer at the cited page without changing its signed file query', () => {
  const url = 'http://filez.test/v/preview/static/js/lib/pdfjs/web/viewer.html?file=encoded-original';
  const finalViewer = 'http://filez.test/v/pandas/web/viewer.html?file=encoded-original';
  expect(positionFilezOriginalPreview(url, 2)).toBe(finalViewer + '#page=2');
  expect(positionFilezOriginalPreview(url, undefined)).toBe(finalViewer);
});
