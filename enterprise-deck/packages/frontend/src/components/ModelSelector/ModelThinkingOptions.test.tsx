import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  resolveModelRequestOptions,
  type ModelCapabilityModel,
} from '@/utils/modelCapabilityOptions';
import type { StoredModelCapabilitySelection } from '@/utils/modelCapabilitySelectionStorage';
import { ModelThinkingOptions } from './ModelThinkingOptions';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('ModelThinkingOptions request selection', () => {
  let container: HTMLDivElement;
  let root: Root;
  let selection: StoredModelCapabilitySelection;
  const model: ModelCapabilityModel = {
    supportsAdaptiveThinking: true,
    effortLevels: [
      { level: 3, label: 'high' },
      { level: 4, label: 'max' },
    ],
    defaultEffortLevel: 3,
    contextWindows: [{ tokens: 131072, display: '128K' }],
    supportsFastMode: true,
  };

  function Harness({ capabilityModel = model }: { capabilityModel?: ModelCapabilityModel }) {
    const [stored, setStored] = useState(selection);
    return (
      <I18nProvider i18n={i18n}>
        <ModelThinkingOptions
          model={capabilityModel}
          storedSelection={stored}
          onSelectionChange={next => {
            selection = next;
            setStored(next);
          }}
        />
      </I18nProvider>
    );
  }

  function click(label: string) {
    const button = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role=radio]'),
    ).find(element => element.textContent === label);
    expect(button).toBeDefined();
    act(() => button?.click());
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    selection = {
      thinkingEnabled: false,
      effortLevel: 3,
      contextWindowTokens: 131072,
      fastModeEnabled: true,
    };
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('selects effort and enables thinking together while preserving other request options', () => {
    act(() => root.render(<Harness />));
    click('Max');
    expect(resolveModelRequestOptions(model, selection)).toEqual({
      thinkingEnabled: true,
      selectedEffortLabel: 'max',
      selectedContextWindowTokens: 131072,
      fastModeEnabled: true,
    });
    expect(container.querySelector('[aria-checked=true]')?.textContent).toBe('Max');
    click('Off');
    expect(resolveModelRequestOptions(model, selection).thinkingEnabled).toBe(false);
    expect(container.querySelector('[aria-checked=true]')?.textContent).toBe('Off');
    click('High');
    expect(resolveModelRequestOptions(model, selection).selectedEffortLabel).toBe('high');
    expect(resolveModelRequestOptions(model, selection).thinkingEnabled).toBe(true);
  });

  it('does not offer off for mandatory thinking and preserves custom effort names in requests', () => {
    const customModel: ModelCapabilityModel = {
      supportsAdaptiveThinking: false,
      effortLevels: [{ level: 8, label: 'my_custom_effort' }],
    };
    act(() => root.render(<Harness capabilityModel={customModel} />));
    expect(container.textContent).not.toContain('Off');
    click('My Custom Effort');
    expect(resolveModelRequestOptions(customModel, selection).selectedEffortLabel).toBe(
      'my_custom_effort',
    );
    expect(resolveModelRequestOptions(customModel, selection).thinkingEnabled).toBe(true);
  });
});
