import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { AddToChatService } from '../../services/addToChat';
import { AddToChatProvider, getActiveAddToChatService } from './AddToChatProvider';
import { useAddToChat } from './useAddToChat';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean })
  .IS_REACT_ACT_ENVIRONMENT = true;

describe('AddToChatProvider', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
    }
    container?.remove();
    root = null;
    container = null;
  });

  it('keeps the same service while the Workbench changes workspace', () => {
    const services: AddToChatService[] = [];
    const Probe = () => {
      services.push(useAddToChat());
      return null;
    };

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <AddToChatProvider workspaceId='workspace-a'>
          <Probe />
        </AddToChatProvider>,
      );
    });
    const firstService = services.at(-1);
    expect(firstService).toBeDefined();
    expect(getActiveAddToChatService()).toBe(firstService);

    act(() => {
      root?.render(
        <AddToChatProvider workspaceId='workspace-b'>
          <Probe />
        </AddToChatProvider>,
      );
    });

    expect(services.at(-1)).toBe(firstService);
    expect(getActiveAddToChatService()).toBe(firstService);
  });
});
