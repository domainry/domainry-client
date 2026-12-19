import { beforeEach, describe, expect, it } from 'vitest';
import {
  getBrowserState,
  getBrowserHistory,
  getBrowserViewport,
  makeBrowserScopeKey,
  recordBrowserHistory,
  setBrowserState,
  setBrowserViewport,
} from './BrowserEditorStore';

describe('BrowserEditorStore manager scope isolation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('builds composite keys only when a manager session is present', () => {
    expect(makeBrowserScopeKey(7)).toBe('7');
    expect(makeBrowserScopeKey(7, 'mgr-a')).toBe('7::mgr-a');
  });

  it('isolates tab state between two managers under the same project', () => {
    const keyA = makeBrowserScopeKey(10, 'mgr-a');
    const keyB = makeBrowserScopeKey(10, 'mgr-b');

    setBrowserState(keyA, {
      tabs: [{ id: 't1', url: 'https://a.example', title: 'A', favicon: null }],
      activeTabId: 't1',
    });

    expect(getBrowserState(keyA)?.tabs[0]?.url).toBe('https://a.example');
    // Manager B must not see manager A's tabs.
    expect(getBrowserState(keyB)).toBeUndefined();
  });

  it('isolates the regular (no-manager) bucket from manager buckets', () => {
    const regular = makeBrowserScopeKey(20);
    const manager = makeBrowserScopeKey(20, 'mgr-a');

    setBrowserState(regular, {
      tabs: [{ id: 'r1', url: 'https://regular.example', title: 'R', favicon: null }],
      activeTabId: 'r1',
    });

    expect(getBrowserState(manager)).toBeUndefined();
    expect(getBrowserState(regular)?.tabs[0]?.id).toBe('r1');
  });

  it('preserves the address bar mode for each tab', () => {
    const key = makeBrowserScopeKey(21);

    setBrowserState(key, {
      tabs: [
        {
          id: 'url-tab',
          url: 'https://google.com',
          title: 'Google',
          favicon: null,
          addressBarMode: 'url-input',
        },
        {
          id: 'preview-tab',
          url: 'https://preview.example',
          title: 'Preview',
          favicon: null,
          addressBarMode: 'route-switcher',
        },
      ],
      activeTabId: 'url-tab',
    });

    expect(getBrowserState(key)?.tabs.map(tab => tab.addressBarMode)).toEqual([
      'url-input',
      'route-switcher',
    ]);
  });

  it('keeps viewport selection independent per manager', () => {
    const keyA = makeBrowserScopeKey(30, 'mgr-a');
    const keyB = makeBrowserScopeKey(30, 'mgr-b');

    setBrowserViewport(keyA, 'mobile');

    expect(getBrowserViewport(keyA)).toBe('mobile');
    expect(getBrowserViewport(keyB)).toBe('desktop');
  });

  it('ignores invalid scope keys (projectId <= 0)', () => {
    setBrowserState('0::mgr-a', {
      tabs: [{ id: 'x', url: 'https://x.example', title: 'X', favicon: null }],
      activeTabId: 'x',
    });
    expect(getBrowserState('0::mgr-a')).toBeUndefined();
  });

  it('keeps only the 20 most recent unique history URLs', () => {
    for (let index = 0; index < 25; index += 1) {
      recordBrowserHistory({
        url: `https://example.com/${index}`,
        title: `Page ${index}`,
        favicon: null,
      });
    }

    const history = getBrowserHistory();
    expect(history).toHaveLength(20);
    expect(history[0]?.url).toBe('https://example.com/24');
    expect(history.at(-1)?.url).toBe('https://example.com/5');
  });

  it('merges legacy project-scoped history into one global list', () => {
    localStorage.setItem(
      'verdent.browser.history',
      JSON.stringify({
        'local:project:41': [
          { url: 'https://a.example', title: 'A', favicon: null, visitedAt: 1 },
        ],
        'local:project:42::manager-a': [
          { url: 'https://b.example', title: 'B', favicon: null, visitedAt: 2 },
        ],
      }),
    );

    expect(getBrowserHistory().map(entry => entry.url)).toEqual([
      'https://b.example/',
      'https://a.example/',
    ]);
    expect(Object.keys(JSON.parse(localStorage.getItem('verdent.browser.history') ?? '{}'))).toEqual([
      'global',
    ]);
  });

  it('deduplicates equivalent root URLs with and without a trailing slash', () => {
    recordBrowserHistory({
      url: 'https://www.baidu.com',
      title: 'Loading',
      favicon: null,
    });
    recordBrowserHistory({
      url: 'https://www.baidu.com/',
      title: 'Baidu',
      favicon: null,
    });

    expect(getBrowserHistory()).toMatchObject([
      { url: 'https://www.baidu.com/', title: 'Baidu' },
    ]);
  });

  it('keeps redirects and hash changes from one browser tab as a single visit', () => {
    recordBrowserHistory({
      url: 'https://mail.qq.com/',
      title: 'Loading',
      favicon: null,
      visitId: 'tab-1',
    });
    recordBrowserHistory({
      url: 'https://wx.mail.qq.com/home/index?sid=token#/',
      title: 'QQ Mail',
      favicon: null,
      visitId: 'tab-1',
    });
    recordBrowserHistory({
      url: 'https://wx.mail.qq.com/home/index?sid=token#/list/1/1',
      title: 'QQ Mail',
      favicon: null,
      visitId: 'tab-1',
    });

    expect(getBrowserHistory()).toMatchObject([
      {
        url: 'https://wx.mail.qq.com/home/index?sid=token#/list/1/1',
        title: 'QQ Mail',
        visitId: 'tab-1',
      },
    ]);
  });
});
