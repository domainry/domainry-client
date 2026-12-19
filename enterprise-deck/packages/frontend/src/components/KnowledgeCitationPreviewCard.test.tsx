import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { KnowledgeCitationPreviewCard } from './KnowledgeCitationPreviewCard';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), openBrowser: vi.fn(), error: vi.fn() }));
vi.mock('./KnowledgeCitationOriginalPreview', () => ({
  KnowledgeCitationOriginalPreview: ({ adaptiveImage }: { adaptiveImage?: boolean }) => (
    <div data-testid='knowledge-citation-original-preview' data-adaptive-image={String(Boolean(adaptiveImage))} />
  ),
  positionFilezOriginalPreview: (url: string) => url,
}));
vi.mock('./MobileHtmlPreview/openUrlInPreview', () => ({ openUrlInPreview: mocks.openBrowser }));
vi.mock('./Toast', () => ({ toastController: { error: mocks.error } }));
vi.mock('./FileIcon', () => ({ FileIcon: () => null }));
vi.mock('../models/EnterpriseIdentityModel', () => ({
  enterpriseIdentityModel: { state: { status: 'signed_in', origin: 'https://enterprise.test', user: { userId: 'user', organizationId: 'workspace' } } },
}));
vi.mock('../services/IPCService', () => ({
  ipcService: { enterpriseKnowledge: { previewOriginalCitation: mocks.fetch } },
}));
afterEach(() => vi.clearAllMocks());

it.each(['expanded', 'compact'] as const)('opens a %s document as a top-level source tab without expanding or moving the feed', async displayMode => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const outerClick = vi.fn();
  const context = { provider: 'filez' as const, docId: 'doc', spaceId: 'space', anchor: { sheet: 'Sheet1', row_range: [2, 3] as [number, number] } };
  try {
    await act(async () => { root.render(<I18nProvider i18n={i18n}><div onClick={outerClick}>
      <KnowledgeCitationPreviewCard href='filez://ent/original.xlsx?neid=1&nsid=1' title='original.xlsx'
        linkKind='filez' fileKind='spreadsheet' sourceLabel='Filez' onClick={vi.fn()} context={context} displayMode={displayMode}>
        original.xlsx
      </KnowledgeCitationPreviewCard>
    </div></I18nProvider>); });
    container.scrollTop = 800;
    await act(async () => {
      container.querySelector<HTMLAnchorElement>('a')!.click();
      container.querySelector<HTMLAnchorElement>('a')!.click();
    });
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.openBrowser).toHaveBeenCalledTimes(2);
    const reference = container.querySelector<HTMLAnchorElement>('[data-testid="knowledge-citation-card"]');
    expect(reference?.getAttribute('data-knowledge-citation-layout')).toBe('inline');
    expect(reference?.className).not.toMatch(/(?:^|\s)(?:border|bg-)/);
    const firstRequest = mocks.openBrowser.mock.calls[0]![0];
    expect(firstRequest).toMatchObject({
      url: 'filez://ent/original.xlsx?neid=1&nsid=1',
      title: 'original.xlsx',
      sourceDocument: {
        href: 'filez://ent/original.xlsx?neid=1&nsid=1',
        context,
        landscape: true,
      },
    });
    expect(firstRequest.resourceKey).toContain('filez:space:1:1');
    await act(async () => { container.querySelector<HTMLAnchorElement>('a')!.click(); });
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.openBrowser).toHaveBeenCalledTimes(3);
    expect(mocks.openBrowser.mock.calls[2]![0]).toEqual(firstRequest);
    expect(container.querySelector('[data-testid="knowledge-citation-original-preview"]')).toBeNull();
    expect(container.scrollTop).toBe(800);
    expect(outerClick).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
  } finally { act(() => root.unmount()); container.remove(); }
});

it('renders an adaptive image preview and does not reload it when clicked again', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<I18nProvider i18n={i18n}>
      <KnowledgeCitationPreviewCard href='filez://ent/poster.png?neid=2&nsid=1' title='poster.png'
        linkKind='filez' fileKind='image' sourceLabel='Filez' onClick={vi.fn()} displayMode='compact'>poster.png</KnowledgeCitationPreviewCard>
    </I18nProvider>); });
    expect(container.querySelector('[data-testid="knowledge-citation-original-preview"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="knowledge-citation-card"]')?.getAttribute('data-knowledge-citation-layout')).toBe('visual');
    expect(container.querySelector('[data-testid="knowledge-citation-original-preview"]')?.getAttribute('data-adaptive-image')).toBe('true');
    await act(async () => { container.querySelector<HTMLAnchorElement>('a')!.click(); });
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.openBrowser).not.toHaveBeenCalled();
  } finally { act(() => root.unmount()); container.remove(); }
});

it('opens audio from original bytes in a top-level source tab', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const context = {
    provider: 'filez' as const,
    docId: 'audio-doc',
    spaceId: 'space',
    anchor: { time_range_ms: [60_000, 115_000] as [number, number] },
  };
  try {
    await act(async () => { root.render(<I18nProvider i18n={i18n}>
      <KnowledgeCitationPreviewCard href='filez://ent/meeting.mp3?neid=3&nsid=1' title='meeting.mp3'
        linkKind='filez' fileKind='audio' sourceLabel='Filez' onClick={vi.fn()} context={context}>
        meeting.mp3
      </KnowledgeCitationPreviewCard>
    </I18nProvider>); });
    await act(async () => { container.querySelector<HTMLAnchorElement>('a')!.click(); });
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.openBrowser).toHaveBeenCalledWith(expect.objectContaining({
      url: 'filez://ent/meeting.mp3?neid=3&nsid=1',
      title: 'meeting.mp3',
      sourceDocument: {
        href: 'filez://ent/meeting.mp3?neid=3&nsid=1',
        context,
        landscape: false,
      },
    }));
  } finally { act(() => root.unmount()); container.remove(); }
});

it('resolves an authorized generic file only after the inline reference is clicked', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mocks.fetch.mockResolvedValue({ openURL: 'https://filez.test/preview/archive' });
  try {
    await act(async () => { root.render(<I18nProvider i18n={i18n}>
      <KnowledgeCitationPreviewCard href='filez://ent/archive.zip?neid=4&nsid=1' title='archive.zip'
        linkKind='filez' fileKind='archive' sourceLabel='Filez' onClick={vi.fn()}>
        archive.zip
      </KnowledgeCitationPreviewCard>
    </I18nProvider>); });
    expect(mocks.fetch).not.toHaveBeenCalled();
    await act(async () => {
      container.querySelector<HTMLAnchorElement>('a')!.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mocks.fetch).toHaveBeenCalledWith('filez://ent/archive.zip?neid=4&nsid=1', undefined);
    expect(mocks.openBrowser).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://filez.test/preview/archive',
      title: 'archive.zip',
    }));
  } finally { act(() => root.unmount()); container.remove(); }
});
