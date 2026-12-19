import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openMain: vi.fn(),
}));

vi.mock('@lingui/react', () => ({ useLingui: () => undefined }));
vi.mock('@lingui/core/macro', () => ({
  t: (message: TemplateStringsArray) => message.join(''),
}));
vi.mock('@verdent/design', () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(' '),
}));
vi.mock('@verdent/design/icons', () => ({
  ChannelsIcon: () => <span />,
  SidebarAutomationsIcon: () => <span />,
}));
vi.mock('../../AutomationsPage/automationStatusNoticeStore', () => ({
  automationStatusNoticeStore: {
    status: null,
    acknowledge: vi.fn(),
  },
}));
vi.mock('./logSidebar', () => ({ logSidebarClick: vi.fn() }));

import { CapabilitiesSection } from './CapabilitiesSection';

describe('CapabilitiesSection', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('does not render global shortcuts in the Projects sidebar', async () => {
    const model = {
      activeMainRoute: { kind: 'project-task' },
      openMain: mocks.openMain,
    };
    await act(async () =>
      root.render(<CapabilitiesSection model={model as never} catalog='projects' />),
    );

    expect(container.querySelectorAll('button')).toHaveLength(0);
  });

  it('keeps only manager-scoped capabilities in the Managers sidebar', async () => {
    const model = {
      activeMainRoute: { kind: 'project-task' },
      openMain: mocks.openMain,
    };
    await act(async () =>
      root.render(<CapabilitiesSection model={model as never} catalog='managers' />),
    );

    const labels = Array.from(container.querySelectorAll('button')).map(button =>
      button.textContent?.trim(),
    );
    expect(labels).toEqual(['Scheduled', 'Channels']);
  });
});
