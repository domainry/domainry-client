import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { AssistantTurnModule } from './AssistantTurnModule';

describe('AssistantTurnModule', () => {
  it('shares one vertical gap between adjacent modules', () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <>
          <AssistantTurnModule data-testid='first' />
          <AssistantTurnModule data-testid='second' />
        </>,
      );
    });

    const first = container.querySelector('[data-testid="first"]');
    const second = container.querySelector('[data-testid="second"]');
    expect(first && window.getComputedStyle(first).marginTop).toBe('8px');
    expect(first && window.getComputedStyle(first).marginBottom).toBe('8px');
    expect(second && window.getComputedStyle(second).marginTop).toBe('0px');
    expect(second && window.getComputedStyle(second).marginBottom).toBe('8px');

    act(() => root.unmount());
    container.remove();
  });
});
