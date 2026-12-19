import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingConfig } from './types';
import { useOnboardingQueue } from './useOnboardingQueue';

const mocks = vi.hoisted(() => ({
  appController: {
    user: {
      isLoggedIn: true,
    },
  },
}));

vi.mock('@/models/AppController', () => ({
  appController: mocks.appController,
}));

function HookProbe({
  configs,
  enabled,
  onValue,
}: {
  configs: OnboardingConfig[];
  enabled: boolean;
  onValue: (value: OnboardingConfig | null) => void;
}) {
  const value = useOnboardingQueue(configs, 'workspace-1', enabled);
  onValue(value);
  return null;
}

describe('useOnboardingQueue', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const anchor = document.createElement('div');
    anchor.setAttribute('data-onboarding-id', 'anchor-1');
    document.body.appendChild(anchor);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    document
      .querySelectorAll('[data-onboarding-id="anchor-1"]')
      .forEach(node => node.parentElement?.removeChild(node));
  });

  it('returns null while disabled and resolves after re-enabled', async () => {
    const config: OnboardingConfig = {
      tourId: 'tour-disabled-until-account-selection',
      steps: [{ anchorId: 'anchor-1', title: 'Welcome' }],
    };
    let latest: OnboardingConfig | null = null;

    await act(async () => {
      root.render(
        <HookProbe
          configs={[config]}
          enabled={false}
          onValue={value => {
            latest = value;
          }}
        />,
      );
    });

    expect(latest).toBeNull();

    await act(async () => {
      root.render(
        <HookProbe
          configs={[config]}
          enabled
          onValue={value => {
            latest = value;
          }}
        />,
      );
    });

    expect(latest?.tourId).toBe('tour-disabled-until-account-selection');
  });
});
