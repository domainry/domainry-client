import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { LocaleType, type IWorkbookData } from '@univerjs/core';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { KnowledgeCitationWorkbookView } from './KnowledgeCitationWorkbookView';

it('opens the exact source sheet and rows without creating a global spreadsheet editor', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const snapshot: IWorkbookData = {
    id: 'source', name: 'Original workbook', appVersion: '1', locale: LocaleType.EN_US,
    styles: {}, sheetOrder: ['first', 'second'], sheets: {
      first: { id: 'first', name: 'Overview', cellData: { 0: { 0: { v: 'Overview source' } } } },
      second: { id: 'second', name: 'Inventory', cellData: {
        0: { 0: { v: 'Region' }, 1: { v: 'Threshold' } },
        1: { 0: { v: 'East' }, 1: { v: 73, s: { bl: 1, bg: { rgb: '#ff0000' } } } },
        2: { 0: { v: 'South' }, 1: { v: 58 } },
      } },
    },
  };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onReady = vi.fn();
  const onFailure = vi.fn();
  try {
    await act(async () => { root.render(<I18nProvider i18n={i18n}>
      <KnowledgeCitationWorkbookView snapshot={snapshot} anchor={{ sheet: 'Inventory', row_range: [2, 2] }}
        onReady={onReady} onFailure={onFailure} />
    </I18nProvider>); });
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onFailure).not.toHaveBeenCalled();
    expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Inventory');
    expect(Array.from(container.querySelectorAll('[data-matched="true"]')).map(cell => cell.textContent)).toEqual(['East', '73']);
    const threshold = Array.from(container.querySelectorAll<HTMLTableCellElement>('td')).find(cell => cell.textContent === '73')!;
    expect(threshold.style.backgroundColor).toBe('rgb(255, 0, 0)');
    expect(threshold.style.fontWeight).toBe('bold');
    expect(container.querySelector('textarea,input,canvas')).toBeNull();
    container.scrollTop = 200;
    await act(async () => { container.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="false"]')!.click(); });
    expect(container.textContent).toContain('Overview source');
    expect(container.scrollTop).toBe(200);
    expect(container.querySelector('textarea,input,canvas')).toBeNull();
  } finally { act(() => root.unmount()); container.remove(); }
});
