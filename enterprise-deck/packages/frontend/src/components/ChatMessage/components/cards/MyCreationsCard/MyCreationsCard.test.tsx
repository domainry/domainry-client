import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logConvFinish } from '@/components/ChatMessage/components/MessageList/assistant-message/logConvFinish';
import { openArtifact } from '@/components/ManagerTabs/artifactOpen';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { MyCreationsCard } from './index';

const contextMock = vi.hoisted(() => ({
  value: {
    session: null,
    project: {
      id: 166,
      orchestratorProjectIdOrNull: 'local-project-uuid',
      sourceKind: 'local',
      type: 'local',
      ref: { source: 'local', projectId: 166 },
    },
    managerSession: undefined,
  },
}));

vi.mock('@/components/ManagerTabs/artifactOpen', () => ({
  openArtifact: vi.fn(),
}));

vi.mock('@/components/MobileHtmlPreview/openUrlInPreview', () => ({
  openUrlInPreview: vi.fn(),
}));

vi.mock('@/components/ChatMessage/hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => contextMock.value,
}));

vi.mock('@/components/ChatMessage/components/MessageList/assistant-message/logConvFinish', () => ({
  logConvFinish: vi.fn(),
}));

describe('MyCreationsCard', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.mocked(openUrlInPreview).mockClear();
    vi.mocked(openArtifact).mockClear();
    vi.mocked(logConvFinish).mockClear();
    contextMock.value = {
      session: null,
      project: {
        id: 166,
        orchestratorProjectIdOrNull: 'local-project-uuid',
        sourceKind: 'local',
        type: 'local',
        ref: { source: 'local', projectId: 166 },
      },
      managerSession: undefined,
    };
  });

  function renderWebsite(url: string, title?: string) {
    act(() => {
      root.render(
        <MyCreationsCard
          items={[{ type: 'url', url, title, category: 'Websites' }]}
        />,
      );
    });
  }

  it('shows Windows file URLs without the URL pathname leading slash', () => {
    act(() => {
      root.render(
        <MyCreationsCard
          items={[
            {
              type: 'url',
              url: 'file:///D:/projects/backrooms-personal-site/index.html',
              category: 'Websites',
            },
          ]}
        />,
      );
    });

    const title = container.querySelector('.text-\\[14px\\]');
    expect(title?.textContent).toBe('D:/projects/backrooms-personal-site/index.html');
    expect(title?.classList.contains('text-[14px]')).toBe(true);
    expect(title?.classList.contains('font-medium')).toBe(true);
    expect(container.querySelector('.text-\\[12px\\].leading-\\[18px\\]')?.textContent).toBe(
      'file:///D:/projects/backrooms-personal-site/index.html',
    );
    expect(title?.parentElement?.classList.contains('flex-col')).toBe(true);
    expect(container.querySelector('.px-3.py-2')).not.toBeNull();
    expect(container.querySelector('svg[width="20"][height="20"]')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.overflow-hidden')?.classList.contains('rounded-[12px]')).toBe(
      true,
    );
    expect(container.textContent).toContain('Preview');
    expect(container.textContent).not.toContain('Open');
  });

  it('uses Preview without an icon for website creations', () => {
    act(() => {
      root.render(
        <MyCreationsCard
          items={[
            {
              type: 'url',
              url: 'file:///Users/yz/Desktop/worldcup-2026/index.html',
              title: 'FIFA World Cup 2026',
              category: 'Websites',
            },
          ]}
        />,
      );
    });

    const previewButton = container.querySelector('button[aria-label="Preview"]');
    expect(previewButton?.textContent).toBe('Preview');
    expect(previewButton?.classList.contains('h-[30px]')).toBe(true);
    expect(previewButton?.classList.contains('min-w-12')).toBe(true);
    expect(previewButton?.classList.contains('rounded-[8px]')).toBe(true);
    expect(previewButton?.classList.contains('border-black-clear-10-v2')).toBe(true);
    expect(previewButton?.classList.contains('bg-transparent')).toBe(true);
    expect(previewButton?.classList.contains('px-2.5')).toBe(true);
    expect(previewButton?.classList.contains('py-[3px]')).toBe(true);
    expect(previewButton?.classList.contains('text-sm')).toBe(true);
    expect(previewButton?.classList.contains('font-normal')).toBe(true);
    expect(previewButton?.classList.contains('leading-[22px]')).toBe(true);
    expect(previewButton?.querySelector('svg')).toBeNull();
    expect(previewButton?.parentElement?.classList.contains('h-[30px]')).toBe(true);
    expect(previewButton?.parentElement?.classList.contains('gap-2')).toBe(true);
  });

  it('delegates file creation opening to the product shell', () => {
    const onOpenFile = vi.fn();
    act(() => {
      root.render(
        <MyCreationsCard
          items={[{ path: '/workspace/report.pdf', category: 'Documents' }]}
          onOpenFile={onOpenFile}
        />,
      );
    });

    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Open"]')?.click());
    expect(onOpenFile).toHaveBeenCalledWith({
      path: '/workspace/report.pdf',
      category: 'Documents',
    });
    expect(openArtifact).not.toHaveBeenCalled();
  });

  it('keeps Manager session creations in the standalone editor', () => {
    const managerWorkspace = { key: 'local:0:manager-workspace' };
    contextMock.value = {
      session: { id: 'manager-session' },
      project: {
        id: 0,
        sourceKind: 'local',
        ref: { source: 'local', projectId: 0 },
        activeWorkspace: managerWorkspace,
        workspaces: [managerWorkspace],
      },
      managerSession: undefined,
      managerMode: true,
    };

    act(() => {
      root.render(
        <MyCreationsCard
          items={[{ type: 'file', path: 'new-project/report.md', category: 'Documents' }]}
        />,
      );
    });
    act(() => {
      container.querySelector('button')?.click();
    });

    expect(openArtifact).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ taskSessionId: 'manager-session' }),
        fallbackWorkspace: managerWorkspace,
        openInProjectWorkspace: false,
      }),
    );
  });

  it('falls back to the first project workspace when no workspace is active', () => {
    const firstWorkspace = { key: 'ssh:52:workspace-first' };
    contextMock.value = {
      session: { id: 'manager-worker-session' },
      project: {
        id: 52,
        sourceKind: 'local',
        ref: { source: 'local', projectId: 52 },
        activeWorkspace: null,
        workspaces: [firstWorkspace],
      },
      managerSession: undefined,
    };

    act(() => {
      root.render(
        <MyCreationsCard
          items={[{ type: 'file', path: '.verdent/plans/plan.md', category: 'Documents' }]}
        />,
      );
    });
    act(() => {
      container.querySelector('button')?.click();
    });

    expect(openArtifact).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ taskSessionId: 'manager-worker-session' }),
        fallbackWorkspace: firstWorkspace,
      }),
    );
  });

  it('uses the Storybook document icon for file creations', () => {
    act(() => {
      root.render(
        <MyCreationsCard
          items={[{ type: 'file', path: '/project/README.md', category: 'Documents' }]}
        />,
      );
    });

    const fileIcon = container.querySelector('svg[width="20"][height="20"]');
    expect(fileIcon?.getAttribute('width')).toBe('20');
    expect(fileIcon?.getAttribute('height')).toBe('20');
    expect(fileIcon?.classList.contains('text-black-clear-65-v2')).toBe(true);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('Markdown');
    const openButton = container.querySelector('button[aria-label="Open"]');
    expect(openButton?.textContent).toBe('Open');
    expect(openButton?.querySelector('svg')).toBeNull();
  });

  it('uses the earth icon for HTML file creations', () => {
    act(() => {
      root.render(
        <MyCreationsCard
          items={[
            {
              type: 'file',
              path: '/project/compare.html',
              category: 'Websites',
            },
          ]}
        />,
      );
    });

    const fileIcon = container.querySelector('svg[width="20"][height="20"]');
    expect(fileIcon?.querySelector('path')?.getAttribute('d')).toContain('M12 2C');
    expect(container.textContent).toContain('compare.html');
    expect(container.textContent).toContain('Preview');
  });

  it('keeps the Open action text-only for non-website, non-Markdown creations', () => {
    act(() => {
      root.render(
        <MyCreationsCard
          items={[{ type: 'file', path: '/project/report.pdf', category: 'Documents' }]}
        />,
      );
    });

    const openButton = container.querySelector('button[aria-label="Open"]');
    expect(openButton?.textContent).toBe('Open');
    expect(openButton?.querySelector('svg')).toBeNull();
  });
});
