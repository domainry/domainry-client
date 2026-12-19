import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../RichTextEditor', () => ({
  EditorController: class {
    destroy() {}
    async restoreFromUserMessage() {}
    async copyToClipboard() {}
  },
}));

vi.mock('../../../../MobileHtmlPreview/openUrlInPreview', () => ({
  openUrlInPreview: vi.fn(),
}));

vi.mock('../../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    project: {
      id: 1,
      key: 'project-1',
      ref: { source: 'local', projectId: 1 },
      transport: {},
    },
    workspace: { path: '/workspace' },
  }),
}));

vi.mock('../messageHighlight', () => ({
  HighlightableSurface: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../user-message/UserMessage', () => ({
  UserMessage: () => <div data-testid='steer-user-message' />,
}));

vi.mock('../user-message/UserMessageOperationBar', () => ({
  UserMessageOperationBar: () => <div data-testid='steer-operation-bar' />,
}));

vi.mock('./AssistantTurnHeader', () => ({
  AssistantTurnHeader: ({ isActivelyStreaming }: { isActivelyStreaming: boolean }) => (
    <div
      data-testid='assistant-turn-header'
      data-actively-streaming={String(isActivelyStreaming)}
    />
  ),
}));

describe('RunningSteerMessageItem', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('renders the shared assistant header after a running steer message', async () => {
    const { RunningSteerMessageItem } = await import('./RunningSteerMessageItem');

    act(() => {
      root.render(
        <RunningSteerMessageItem
          isActivelyStreaming
          message={
            {
              id: 'steer-1',
              type: 'userSteer',
              msgId: 42,
              message: { content: [] },
              timestamp: Date.now(),
            } as never
          }
        />,
      );
    });

    expect(container.querySelector('[data-testid="steer-user-message"]')).not.toBeNull();
    expect(container.querySelector('[data-steer-assistant-header]')).not.toBeNull();
    expect(
      container
        .querySelector('[data-testid="assistant-turn-header"]')
        ?.getAttribute('data-actively-streaming'),
    ).toBe('true');
  });
});
