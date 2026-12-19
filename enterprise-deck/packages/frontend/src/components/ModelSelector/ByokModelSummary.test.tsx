import type { AgentModel } from '@verdent/main/types';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ByokModelSummary } from './ByokModelSummary';

vi.mock('@lingui/react', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useLingui: () => ({}),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) =>
        result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

function createModel(overrides: Partial<AgentModel> = {}): AgentModel {
  return {
    key: 'byok:model',
    label: 'Configured model',
    icon: 'openrouter',
    costMultiplier: 1,
    tagline: '',
    creditsDescription: '',
    source: 'byok',
    isCustom: true,
    providerType: 'openrouter',
    ...overrides,
  };
}

describe('ByokModelSummary', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('uses the same configured provider label in the badge and provider details', () => {
    act(() => {
      root.render(<ByokModelSummary model={createModel({ providerLabel: 'OpenRouter' })} />);
    });

    expect(container.textContent).toContain('OpenRouter');
    expect(container.textContent).not.toContain('Provider:');
    expect(container.textContent).not.toContain('Custom');
  });

  it('shows the team API configuration source for team models', () => {
    act(() => {
      root.render(
        <ByokModelSummary
          model={createModel({
            providerLabel: 'AdvisorAPI',
            teamApiKeySource: {
              teamId: 'team-1',
              teamName: 'codeck-team',
              configName: 'AdvisorAPI',
            },
          })}
        />,
      );
    });

    expect(container.textContent).toContain('AdvisorAPI');
    expect(container.textContent).toContain('From your codeck-team API configuration');
    expect(container.textContent).not.toContain('Provider:');
  });
});
