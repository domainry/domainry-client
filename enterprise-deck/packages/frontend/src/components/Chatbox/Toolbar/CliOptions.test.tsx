import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { ChatboxData } from '../ChatboxData';
import { CliModelPicker } from './CliOptions';

vi.mock('./CloudCodexLogin', () => ({ CloudCodexLogin: () => null }));
vi.mock('@verdent/design', () => {
  const wrap = ({ children }: { children: ReactNode }) => <>{children}</>;
  return { Dropdown: wrap, DropdownTrigger: wrap, DropdownMenu: wrap, DropdownItem: wrap };
});

it('loads choices on new tasks and ignores a late cloud binding after switching tasks', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const element = document.createElement('div');
  const root = createRoot(element);
  const auth = vi.fn();
  const catalog = vi.fn(async () => [{ id: 'other', label: 'Other model' }]);
  const pending = Promise.withResolvers<{ model: string; effort: string }>();
  vi.stubGlobal('praxisCloudCodex', () => auth);
  vi.stubGlobal('praxisCliModels', catalog);
  vi.stubGlobal('praxisCloudBinding', (id: string) => id === 'first'
    ? pending.promise : Promise.resolve({ model: 'cloud-model', effort: 'high' }));
  const restoreCloudCodex = vi.fn();
  const show = (sessionId?: string) => {
    const data = { sessionId, agentModel: 'codex/default', cliModels: new Map(), restoreCloudCodex };
    return act(async () => root.render(<CliModelPicker data={data as unknown as ChatboxData} />));
  };
  try {
    await show();
    expect(element.textContent).toContain('Other model');
    await show('first');
    await show('second');
    await act(async () => pending.resolve({ model: 'old', effort: 'low' }));
    expect(restoreCloudCodex.mock.calls).toEqual([['cloud-model', 'high']]);
    expect(element.querySelector('button')?.textContent).toBe('cloud-model · high');
    expect(element.textContent).not.toContain('Other model');
    expect(catalog).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
