import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type SettingsOpenHandler = ((options?: unknown) => void) | undefined;
type SettingsCloseHandler = (() => void) | undefined;
type IpcOpenHandler = (() => void) | undefined;

const mocks = vi.hoisted(() => {
  let settingsOpenHandler: SettingsOpenHandler;
  let settingsCloseHandler: SettingsCloseHandler;
  let ipcOpenHandler: IpcOpenHandler;

  return {
    get settingsOpenHandler() {
      return settingsOpenHandler;
    },
    set settingsOpenHandler(handler: SettingsOpenHandler) {
      settingsOpenHandler = handler;
    },
    get settingsCloseHandler() {
      return settingsCloseHandler;
    },
    set settingsCloseHandler(handler: SettingsCloseHandler) {
      settingsCloseHandler = handler;
    },
    get ipcOpenHandler() {
      return ipcOpenHandler;
    },
    set ipcOpenHandler(handler: IpcOpenHandler) {
      ipcOpenHandler = handler;
    },
    openSettings: vi.fn(),
    onEvent: vi.fn((eventName: string, handler: unknown) => {
      if (eventName === 'settings:open') settingsOpenHandler = handler as SettingsOpenHandler;
      if (eventName === 'settings:close') settingsCloseHandler = handler as SettingsCloseHandler;
    }),
    offEvent: vi.fn((eventName: string) => {
      if (eventName === 'settings:open') settingsOpenHandler = undefined;
      if (eventName === 'settings:close') settingsCloseHandler = undefined;
    }),
    ipcOn: vi.fn((eventName: string, handler: unknown) => {
      if (eventName === 'open-settings') ipcOpenHandler = handler as IpcOpenHandler;
      return () => {
        if (eventName === 'open-settings') ipcOpenHandler = undefined;
      };
    }),
    bottomSheetShow: vi.fn(),
    bottomSheetClose: vi.fn(),
    viewportStore: { isMobile: false },
  };
});

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('../ElectronModal', () => ({
  ElectronModal: ({ children, isOpen }: { children?: ReactNode; isOpen?: boolean }) =>
    isOpen ? <div data-testid='settings-modal'>{children}</div> : null,
  ElectronModalContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));

vi.mock('./SettingsPage', () => ({
  SettingsPage: ({ settingsOptions }: { settingsOptions?: { target?: string } }) => (
    <div data-testid='settings-page'>{settingsOptions?.target ?? 'default'}</div>
  ),
}));

vi.mock('../TabBar/MobileSettingsSheetContent', () => ({
  MobileSettingsSheetContent: () => <div>mobile</div>,
}));

vi.mock('../../models/AppController', () => ({
  appController: {
    openSettings: mocks.openSettings,
    settings: {},
    events: { on: mocks.onEvent, off: mocks.offEvent },
    activeProject: undefined,
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: { on: mocks.ipcOn },
}));

vi.mock('@/components/BottomSheet/bottomSheetService', () => ({
  bottomSheetService: { show: mocks.bottomSheetShow, close: mocks.bottomSheetClose },
}));

vi.mock('@/utils/viewport', () => ({ viewportStore: mocks.viewportStore }));
vi.mock('@/services/editor/openFileIntent', () => ({ openFileIntent: vi.fn() }));

import { GlobalSettingsModalHost } from './GlobalSettingsModalHost';

describe('GlobalSettingsModalHost', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.settingsOpenHandler = undefined;
    mocks.settingsCloseHandler = undefined;
    mocks.ipcOpenHandler = undefined;
    mocks.viewportStore.isMobile = false;
    vi.clearAllMocks();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('opens and closes settings as a modal', () => {
    act(() => root.render(<GlobalSettingsModalHost />));

    act(() => mocks.settingsOpenHandler?.({ target: 'models' }));
    expect(container.textContent).toContain('models');

    act(() => mocks.settingsCloseHandler?.());
    expect(container.textContent).not.toContain('models');
  });

  it('forwards the native open-settings command to appController', () => {
    act(() => root.render(<GlobalSettingsModalHost />));
    act(() => mocks.ipcOpenHandler?.());
    expect(mocks.openSettings).toHaveBeenCalledTimes(1);
  });
});
