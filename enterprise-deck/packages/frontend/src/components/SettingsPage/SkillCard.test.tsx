import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const themeState = vi.hoisted(() => ({ dark: false }));

vi.mock('@verdent/service-store-sdk', () => ({
  useService: () => ({
    isDarkMode: () => themeState.dark,
    useStore: (selector: () => boolean) => selector(),
  }),
}));

vi.mock('@/models/theme', () => ({ ThemeStore: class ThemeStore {} }));
vi.mock('@/assets/skill-default-icon-light.png', () => ({ default: 'default-light-icon' }));
vi.mock('@/assets/skill-default-icon-dark.png', () => ({ default: 'default-dark-icon' }));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings.join(''),
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({ i18n: { _: (descriptor: { message?: string }) => descriptor.message ?? '' } }),
}));

vi.mock('@verdent/design', () => ({
  cn: (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' '),
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@verdent/design/icons', () => ({
  DeleteIcon: () => <span data-testid='delete-icon' />,
  PlusAddIcon: () => <span data-testid='add-icon' />,
  SendToChatIcon: () => <span data-testid='add-to-chat-icon' />,
  ShowIcon: () => <span data-testid='show-icon' />,
}));

vi.mock('@verdent/design/v2', () => ({
  IconButton: ({
    icon,
    tooltip,
    onPress,
    isDisabled,
    size,
  }: {
    icon: React.ReactNode;
    tooltip?: string;
    onPress?: () => void;
    isDisabled?: boolean;
    size?: number | string;
  }) => (
    <button
      type='button'
      aria-label={tooltip}
      data-icon-button-size={size}
      disabled={isDisabled}
      onClick={onPress}
    >
      {icon}
    </button>
  ),
  Popover: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PopoverTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('lucide-react', () => ({
  Loader2: () => <span data-testid='loader' />,
}));

vi.mock('../Skill/BuiltinSkillBadge', () => ({
  BuiltinSkillBadge: () => <span data-testid='builtin-badge' />,
}));

import { SkillCard } from './SkillCard';
import { StoreSkillCard } from './StoreSkillCard';

describe('SkillCard plugin-aligned icons', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    themeState.dark = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('renders the skill logo at 28px', async () => {
    await act(async () => {
      root.render(
        <SkillCard
          name='Playwright'
          iconLight='data:image/png;base64,playwright-icon'
        />,
      );
    });

    const iconImages = container.querySelectorAll<HTMLImageElement>('.skill-card-icon');
    expect(iconImages).toHaveLength(1);
    expect(iconImages[0]?.className).toContain('h-7 w-7');
    expect(iconImages[0]?.getAttribute('src')).toBe('data:image/png;base64,playwright-icon');
  });

  it('switches to the supplied dark icon with the application theme', async () => {
    themeState.dark = true;
    await act(async () => {
      root.render(
        <SkillCard
          name='Find Skills'
          iconLight='data:image/png;base64,light-icon'
          iconDark='data:image/png;base64,dark-icon'
        />,
      );
    });

    const iconImages = container.querySelectorAll<HTMLImageElement>('.skill-card-icon');
    expect(iconImages).toHaveLength(1);
    expect(iconImages[0]?.getAttribute('src')).toBe('data:image/png;base64,dark-icon');
  });

  it('uses the default icon for a user-added skill without its own icon', async () => {
    await act(async () => {
      root.render(<SkillCard name='My Custom Skill' />);
    });

    const iconImages = container.querySelectorAll<HTMLImageElement>('.skill-card-icon');
    expect(iconImages).toHaveLength(1);
    expect(iconImages[0]?.getAttribute('src')).toBe('default-light-icon');
  });

  it('uses the icon supplied by a user-installed skill', async () => {
    await act(async () => {
      root.render(
        <SkillCard
          name='My Custom Skill'
          iconLight='data:image/png;base64,light-icon'
          iconDark='data:image/png;base64,dark-icon'
        />,
      );
    });

    const iconImages = container.querySelectorAll<HTMLImageElement>('.skill-card-icon');
    expect(iconImages[0]?.getAttribute('src')).toBe('data:image/png;base64,light-icon');
  });

  it('uses the recommended 28px action style on installed cards', async () => {
    const onView = vi.fn();
    const onAddToChat = vi.fn();

    await act(async () => {
      root.render(
        <SkillCard
          name='Playwright'
          onView={onView}
          onAddToChat={onAddToChat}
          forceShowActions
        />,
      );
    });

    const addToChatButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Add to chat"]',
    );

    expect(container.querySelector('button[aria-label="Delete"]')).toBeNull();
    expect(addToChatButton?.dataset.iconButtonSize).toBe('28');
    expect(container.querySelector('[data-testid="add-to-chat-icon"]')).not.toBeNull();

    await act(async () => addToChatButton?.click());
    expect(onAddToChat).toHaveBeenCalledOnce();
    expect(onView).not.toHaveBeenCalled();
  });

  it('renders the recommended install action as a 28px plus button', async () => {
    const onInstall = vi.fn();

    await act(async () => {
      root.render(
        <StoreSkillCard
          skill={{
            id: 'playwright',
            name: 'playwright',
            displayName: 'Playwright',
            description: 'Browser automation',
            sourcePath: '/skills/playwright',
          }}
          onInstall={onInstall}
          onView={() => undefined}
        />,
      );
    });

    const installButton = container.querySelector<HTMLButtonElement>('button[aria-label="Install"]');
    expect(installButton?.dataset.iconButtonSize).toBe('28');
    expect(container.querySelector('[data-testid="add-icon"]')).not.toBeNull();

    await act(async () => installButton?.click());
    expect(onInstall).toHaveBeenCalledOnce();
  });
});
