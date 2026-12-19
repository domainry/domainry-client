import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { runInAction } from 'mobx';
import { act, type ButtonHTMLAttributes, type ReactNode, type SVGProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { viewportStore } from '../../utils/viewport';
import { ProjectTemplatePreviewModal } from './ProjectTemplatePreviewModal';

vi.mock('./logTemplate', () => ({
  logTemplateItemClick: vi.fn(),
  logTemplateItemDisplay: vi.fn(),
}));

vi.mock('@verdent/design', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    className,
    onClick,
    type = 'button',
  }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type={type} className={className} onClick={onClick}>
      {children}
    </button>
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  CircleCloseIcon: (props: SVGProps<SVGSVGElement>) => (
    <svg data-testid='circle-close-icon' {...props} />
  ),
}));

vi.mock('../ElectronModal', () => ({
  ElectronModal: ({
    children,
    isOpen,
  }: {
    children: ReactNode;
    isOpen: boolean;
  }) => {
    if (!isOpen) return null;
    return <div data-testid='electron-modal'>{children}</div>;
  },
  ElectronModalContent: ({ children, className }: { children: () => ReactNode; className?: string }) => <div className={className}>{children()}</div>,
}));

const template = {
  id: 'tpl-1',
  title: 'AssetWise',
  description: 'Track company equipment',
  templateUrl: 'https://example.com/template',
  imageUrl: 'https://example.com/light.png',
  imageUrlDark: 'https://example.com/dark.png',
  zipUrl: 'https://example.com/template.zip',
  metadata: {},
};

describe('ProjectTemplatePreviewModal', () => {
  let container: HTMLDivElement;
  let root: Root;
  let originalWidth: number;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    originalWidth = viewportStore.width;
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    runInAction(() => {
      viewportStore.width = originalWidth;
    });
    container.remove();
    vi.clearAllMocks();
  });

  it('uses white dark-mode text styling for the desktop Use template button', () => {
    runInAction(() => {
      viewportStore.width = 1280;
    });

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTemplatePreviewModal
            isOpen
            template={template}
            onClose={() => {}}
            onUse={() => {}}
          />
        </I18nProvider>,
      );
    });

    const useButton = Array.from(container.querySelectorAll('button')).find(
      element => element.textContent === 'Use template',
    );

    expect(useButton).not.toBeUndefined();
    expect(useButton?.className.split(' ')).toContain('dark:text-white/85');
  });

  it('uses 8px corners for the desktop Preview and Use template buttons', () => {
    runInAction(() => {
      viewportStore.width = 1280;
    });

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTemplatePreviewModal
            isOpen
            template={template}
            onClose={() => {}}
            onUse={() => {}}
          />
        </I18nProvider>,
      );
    });

    const previewButton = Array.from(container.querySelectorAll('button')).find(
      element => element.textContent === 'Preview',
    );
    const useButton = Array.from(container.querySelectorAll('button')).find(
      element => element.textContent === 'Use template',
    );

    expect(previewButton?.className.split(' ')).toContain('rounded-[8px]');
    expect(useButton?.className.split(' ')).toContain('rounded-[8px]');
  });

  it('marks the desktop iframe with the template preview query parameter', () => {
    runInAction(() => {
      viewportStore.width = 1280;
    });

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTemplatePreviewModal
            isOpen
            template={template}
            onClose={() => {}}
            onUse={() => {}}
          />
        </I18nProvider>,
      );
    });

    const iframe = container.querySelector('iframe');

    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toBe('https://example.com/template?template_preview=1');
  });

  it('renders the desktop close button with the design-system circle close icon', () => {
    runInAction(() => {
      viewportStore.width = 1280;
    });

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTemplatePreviewModal
            isOpen
            template={template}
            onClose={() => {}}
            onUse={() => {}}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="circle-close-icon"]')).not.toBeNull();
  });

  it('uses white dark-mode text styling for the mobile Use template button', () => {
    runInAction(() => {
      viewportStore.width = 375;
    });

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTemplatePreviewModal
            isOpen
            template={template}
            onClose={() => {}}
            onUse={() => {}}
          />
        </I18nProvider>,
      );
    });

    const useButton = Array.from(container.querySelectorAll('button')).find(
      element => element.textContent === 'Use template',
    );

    expect(useButton).not.toBeUndefined();
    expect(useButton?.className.split(' ')).toContain('dark:text-white/85');
  });

  it('marks the mobile iframe with the template preview query parameter', () => {
    runInAction(() => {
      viewportStore.width = 375;
    });

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProjectTemplatePreviewModal
            isOpen
            template={template}
            onClose={() => {}}
            onUse={() => {}}
          />
        </I18nProvider>,
      );
    });

    const iframe = container.querySelector('iframe');

    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toBe('https://example.com/template?template_preview=1');
  });
});
