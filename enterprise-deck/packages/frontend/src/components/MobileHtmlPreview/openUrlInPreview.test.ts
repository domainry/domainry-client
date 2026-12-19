import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openPreview: vi.fn(),
}));

vi.mock('../../models/AppController', () => ({
  appController: { router: mocks },
}));

import { installOpenUrlInPreviewHandler, openUrlInPreview } from './openUrlInPreview';

describe('openUrlInPreview', () => {
  let disposeHandler: (() => void) | null = null;

  beforeEach(() => {
    mocks.openPreview.mockReset();
  });

  afterEach(() => {
    disposeHandler?.();
    disposeHandler = null;
  });

  it('opens URLs in the browser pane by default', () => {
    const url = 'https://docs.verdent.ai/account-billing/pricing';

    openUrlInPreview({ url });

    expect(mocks.openPreview).toHaveBeenCalledWith({
      url,
    });
  });

  it('keeps file URLs unchanged by default', () => {
    const url = 'file:///tmp/site.html';
    const projectRef = { source: 'cloud' as const, projectId: 7 };

    openUrlInPreview({ url, projectRef });

    expect(mocks.openPreview).toHaveBeenCalledWith({
      url,
      projectRef,
    });
  });

  it('lets an installed handler intercept opening', () => {
    const handler = vi.fn(() => true);
    disposeHandler = installOpenUrlInPreviewHandler(handler);

    openUrlInPreview({ url: 'https://example.com/', title: 'Example' });

    expect(handler).toHaveBeenCalledWith(
      { url: 'https://example.com/', title: 'Example' },
      expect.any(Function),
    );
    expect(mocks.openPreview).not.toHaveBeenCalled();

    handler.mockReturnValue(false);
    openUrlInPreview({ url: 'https://example.com/' });
    expect(mocks.openPreview).toHaveBeenCalledOnce();
    disposeHandler();
    handler.mockReturnValue(true);
    openUrlInPreview({ url: 'https://example.com/' });
    expect(mocks.openPreview).toHaveBeenCalledTimes(2);
  });

  it('passes routes to the browser pane so it opens in route-list preview mode', () => {
    const url = 'https://preview.verdent.ai/';
    const routes = [{ path: '/', label: 'Home' }];

    openUrlInPreview({ url, title: 'Preview', routes });

    expect(mocks.openPreview).toHaveBeenCalledWith({
      url,
      title: 'Preview',
      routes,
    });
  });
  it('keeps the command pending and propagates shell failure', async () => {
    let rejectOpen!: (error: Error) => void;
    mocks.openPreview.mockReturnValueOnce(new Promise<void>((_resolve, reject) => { rejectOpen = reject; }));
    let completed = false;
    const command = openUrlInPreview({ url: 'file:///tmp/archive.zip', preferSystemOpen: true });
    const observed = Promise.resolve(command).finally(() => { completed = true; });
    const rejection = expect(observed).rejects.toThrow('System open failed');
    await Promise.resolve();
    expect(completed).toBe(false);
    rejectOpen(new Error('System open failed'));
    await rejection;
  });

  it('keeps synchronous navigation synchronous', () => {
    mocks.openPreview.mockImplementationOnce(() => { throw new Error('Invalid target'); });
    expect(() => openUrlInPreview({ url: 'https://example.com' })).toThrow('Invalid target');
  });


});
