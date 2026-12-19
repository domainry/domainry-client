import { setupI18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import {
  act,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  appViewModel: {
    closeCreateProject: vi.fn(),
    createProjectLocation: 'local' as 'local' | 'cloud',
    createProjectModalOpen: true,
    createProjectModalTelemetrySource: null,
    createProjectModalVariant: 'single' as 'single' | 'picker',
    notifyCreateProjectCreated: vi.fn(),
  },
}));

vi.mock('@verdent/design/v2', () => ({
  Modal: ({
    children,
    className,
    footerContent,
    header,
    isOpen,
    showCloseButton,
  }: {
    children: ReactNode;
    className?: string;
    footerContent?: ReactNode;
    header?: ReactNode;
    isOpen: boolean;
    showCloseButton?: boolean;
  }) =>
    isOpen ? (
      <div
        data-testid='modal-shell'
        data-class-name={className}
        data-show-close-button={String(showCloseButton)}
      >
        <h2>{header}</h2>
        {children}
        <footer>{footerContent}</footer>
      </div>
    ) : null,
  Button: ({
    children,
    isDisabled,
    isLoading,
    onPress,
    size,
    variant,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & {
    isDisabled?: boolean;
    isLoading?: boolean;
    onPress?: () => void;
    size?: number;
    variant?: string;
  }) => (
    <button
      {...props}
      disabled={isDisabled}
      data-loading={String(isLoading)}
      data-size={size}
      data-variant={variant}
      onClick={onPress}
    >
      {children}
    </button>
  ),
  Input: ({
    errorMessage,
    isDisabled,
    isInvalid,
    label,
    onValueChange,
    size,
    ...props
  }: InputHTMLAttributes<HTMLInputElement> & {
    errorMessage?: ReactNode;
    isDisabled?: boolean;
    isInvalid?: boolean;
    label?: ReactNode;
    onValueChange?: (value: string) => void;
    size?: number;
  }) => (
    <label>
      {label}
      <input
        {...props}
        disabled={isDisabled}
        data-invalid={String(isInvalid)}
        data-size={size}
        onChange={event => onValueChange?.(event.target.value)}
      />
      {errorMessage}
    </label>
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  CheckIcon: () => null,
  CloudIcon: () => null,
  SystemIcon: () => null,
}));

vi.mock('../../models/AppController', () => ({
  appController: {},
}));

vi.mock('../../services/cloudProjectTelemetry/projectCreation', () => ({
  logCreateProjectModalClick: vi.fn(),
  logCreateProjectModalDisplay: vi.fn(),
}));

vi.mock('../../services/desktopCloudSource', () => ({
  desktopCloudSource: { createProject: vi.fn() },
}));

vi.mock('../../services/IPCService', () => ({
  ipcService: { projects: {} },
}));

vi.mock('../../utils/filePath', () => ({
  joinPathSegments: vi.fn(),
}));

vi.mock('../AppViewModel', () => ({
  appViewModel: mocks.appViewModel,
}));

vi.mock('./projectCreation', () => ({
  createProjectForLocation: vi.fn(),
}));

import { CreateProjectModal } from './CreateProjectModal';

describe('CreateProjectModal', () => {
  let container: HTMLDivElement;
  let root: Root;
  const i18n = setupI18n({ locale: 'en', messages: { en: {} } });

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.appViewModel.createProjectLocation = 'local';
    mocks.appViewModel.createProjectModalVariant = 'single';
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('uses the shared v2 modal specification for local projects', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <CreateProjectModal />
        </I18nProvider>,
      );
    });

    const modal = container.querySelector('[data-testid="modal-shell"]');
    const input = container.querySelector('[data-testid="create-project-name-input"]');
    const cancel = container.querySelector('[data-testid="create-project-cancel"]');
    const submit = container.querySelector('[data-testid="create-project-submit"]');

    expect(container.querySelector('h2')?.textContent).toBe('Create Project');
    expect(modal?.getAttribute('data-show-close-button')).toBe('true');
    expect(modal?.getAttribute('data-class-name')).toContain('w-[480px]');
    expect(input?.getAttribute('data-size')).toBe('36');
    expect(cancel?.getAttribute('data-variant')).toBe('secondary');
    expect(submit?.getAttribute('data-variant')).toBe('brand');
  });

});
