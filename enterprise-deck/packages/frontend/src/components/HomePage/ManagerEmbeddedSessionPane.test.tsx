import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  logManagerPanelDisplay: vi.fn(),
  logChatboxStop: vi.fn(),
  openSessionTarget: vi.fn(),
}));

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@/services/IPCService', () => ({
  ipcEvent: { on: vi.fn(() => vi.fn()), removeAllListeners: vi.fn() },
  ipcService: new Proxy({}, { get: () => vi.fn() }),
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: {
    showErrorToast: vi.fn(),
  },
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    managerSession: {
      currentViewChatTurns: [],
      session: null,
      isNewCommandTurn: vi.fn(() => false),
      shouldHideNotificationTurn: vi.fn(() => false),
    },
  },
}));

vi.mock('@/components/Motion', () => ({
  Motion: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/SessionConversationSurface', () => ({
  SessionConversationSurface: () => <div data-testid='session-surface' />,
}));

vi.mock('@/services/WindowNavigationService', () => ({
  openSessionTarget: mocks.openSessionTarget,
}));

vi.mock('@verdent/design', () => ({
  Spinner: () => <div data-testid='spinner' />,
}));

vi.mock('@verdent/design/icons', () => ({
  ClosureIcon: () => <span />,
  DiffIcon: () => <span />,
  ExpandLargeWindowIcon: () => <span />,
  TodoIcon: () => <span />,
}));

vi.mock('@verdent/design/v2', () => ({
  IconButton: ({ onPress }: { onPress?: () => void }) => <button type='button' onClick={onPress} />,
}));

vi.mock('../AddToChat', () => ({
  AddToChatProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  AddToChatTarget: { Main: 'main' },
  useAddToChatControllerBinding: () => vi.fn(),
}));

vi.mock('../Chatbox/logChatbox', () => ({
  logChatboxStop: mocks.logChatboxStop,
}));

vi.mock('../FileEditor/workspace', () => ({
  useWorkspaceEditorOptional: () => undefined,
  WorkspaceEditorProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../ProjectPage/ContextUsageIndicator', () => ({
  ContextUsageIndicator: () => <div data-testid='context-usage' />,
}));

vi.mock('../ProjectPage/SessionHeader', () => ({
  SessionHeader: () => <div data-testid='session-header' />,
}));

vi.mock('./createEmbeddedSessionViewModels', () => ({
  createEmbeddedSessionViewModels: (project: unknown, workspace: unknown) => ({
    projectView: project,
    workspaceView: workspace,
  }),
}));

vi.mock('./logHome', () => ({
  logManagerPanelDisplay: mocks.logManagerPanelDisplay,
}));

vi.mock('../Workbench/WorkbenchModel', () => ({
  getGlobalWorkbenchModel: vi.fn(() => null),
  workbenchModel: {},
}));

import { ManagerEmbeddedSessionPane } from './ManagerEmbeddedSessionPane';

describe('ManagerEmbeddedSessionPane', () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    globalThis.requestAnimationFrame = callback => {
      callback(0);
      return 0;
    };
    globalThis.cancelAnimationFrame = () => {};
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  it('applies lastModelConfig when embedded task panel mounts', async () => {
    const updateChatboxAgentConfigData = vi.fn();
    const restoreManagerWorkerCapabilitySelection = vi.fn();
    const session = {
      id: 'session-1',
      name: 'Task title',
      status: 'idle',
      lastTurn: null,
      lastUsage: undefined,
      chatboxData: {
        configedByUser: false,
        restoreManagerWorkerCapabilitySelection,
      },
      lastModelConfig: {
        agentModel: 'gpt-5.4',
        planModel: 'gpt-5.4',
        mode: 'normal' as const,
        thinkLevel: 0,
      },
      updateChatboxAgentConfigData,
      setTelemetryContext: vi.fn(),
    };
    const project = { id: 1, name: 'Demo Project' };
    const workspace = { name: 'main' };

    await act(async () => {
      root.render(
        <ManagerEmbeddedSessionPane
          session={session as never}
          project={project as never}
          workspace={workspace as never}
          projectId={1}
          onClose={() => {}}
        />,
      );
    });

    expect(updateChatboxAgentConfigData).toHaveBeenCalledTimes(1);
    expect(updateChatboxAgentConfigData).toHaveBeenCalledWith(session.lastModelConfig);
    expect(restoreManagerWorkerCapabilitySelection).toHaveBeenCalledWith('gpt-5.4', 0);
  });

  it('does not overwrite user-configured chatbox selection', async () => {
    const updateChatboxAgentConfigData = vi.fn();
    const session = {
      id: 'session-2',
      name: 'Task title',
      status: 'idle',
      lastTurn: null,
      lastUsage: undefined,
      chatboxData: {
        configedByUser: true,
        restoreManagerWorkerCapabilitySelection: vi.fn(),
      },
      lastModelConfig: {
        agentModel: 'claude-sonnet-4-6',
        planModel: 'claude-sonnet-4-6',
        mode: 'normal' as const,
        thinkLevel: 1,
      },
      updateChatboxAgentConfigData,
      setTelemetryContext: vi.fn(),
    };
    const project = { id: 1, name: 'Demo Project' };
    const workspace = { name: 'main' };

    await act(async () => {
      root.render(
        <ManagerEmbeddedSessionPane
          session={session as never}
          project={project as never}
          workspace={workspace as never}
          projectId={1}
          onClose={() => {}}
        />,
      );
    });

    expect(updateChatboxAgentConfigData).not.toHaveBeenCalled();
  });
});
