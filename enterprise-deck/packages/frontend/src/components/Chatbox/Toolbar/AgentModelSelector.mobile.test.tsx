import type React from 'react';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const refreshAgentModelsForSelectorMock = vi.fn();
const refreshUsageWindowsMock = vi.fn(async () => {});

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/core', () => ({
  i18n: {
    locale: 'en',
    _: (message: { id?: string; message?: string } | string) =>
      typeof message === 'string' ? message : (message.message ?? message.id ?? ''),
  },
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/models/AppController', async () => {
  const { observable, runInAction } = await import('mobx');

  const user = observable({
    canUseByok: true,
    hasEcoModeAccess: true,
    isEcoMode: false,
    isEcoModeAvailable: true,
    isFreeModeAvailable: true,
    showEcoModeToggle: true,
    canUseEcoMode: true,
    hasPaidPlan: true,
    hasActivePaidSubscription: undefined as boolean | undefined,
    hasEcoModeDefaultSubscription: false,
    isLiteSubscription: false,
    isTeamContext: false,
    subscribed: false,
    tokenFlexibleLeft: 0,
    totalTokenRemaining: 100,
    currentContext: { type: 'personal' as const },
    ecoModeUnavailableReason: undefined as string | undefined,
    isEcoModelKey: (modelKey: string) => modelKey === 'kimi-k2.6',
    toggleEcoMode: vi.fn(async (enabled: boolean) => {
      runInAction(() => {
        user.isEcoMode = enabled;
      });
      return null;
    }),
    refreshUsageWindows: refreshUsageWindowsMock,
    tryShowPopupModals: vi.fn(),
  });

  const appController = observable({
    isModelRestrictedForCurrentUser: () => false,
    events: {
      on: vi.fn(),
      off: vi.fn(),
    },
    agentModels: [
      {
        key: 'gpt-5',
        label: 'GPT-5',
        icon: 'openai',
        enabled: true,
        isCustom: true,
        providerLabel: 'OpenAI',
        isEcoModel: false,
        supportsImages: true,
      },
      {
        key: 'kimi-k2.6',
        label: 'Kimi K2.6',
        icon: 'moonshot',
        enabled: true,
        isEcoModel: true,
        supportsImages: true,
      },
    ],
    teamApiKeyProviders: [],
    settings: {
      agentModels: [],
      smartSuggestionsEnabled: true,
      internal: undefined as { enableAutoModelOption?: boolean } | undefined,
    },
    presetModel: {
      allPresets: [
        {
          id: 'balanced',
          name: 'Balanced',
          agentModel: 'gpt-5',
          planModel: 'gpt-5',
          type: 'system',
        },
      ],
      getDisplayName: () => 'Balanced',
      findPreset: () => undefined,
    },
    refreshAgentModelsForSelector: refreshAgentModelsForSelectorMock,
    refreshByokCatalog: vi.fn().mockResolvedValue(undefined),
    updateSettings: vi.fn(async () => {}),
    shortcut: {
      listenCommand: vi.fn(() => () => {}),
      addContext: vi.fn(),
      removeContext: vi.fn(),
    },
    teamApiKeyProviders: [],
    user,
  });

  return { appController };
});

vi.mock('@/components/BottomSheet/bottomSheetService', () => ({
  bottomSheetService: {
    show: ({ content }: { content: React.ReactNode }) => {
      const renderSheet = (globalThis as { __renderMobileSheet?: (node: React.ReactNode) => void })
        .__renderMobileSheet;
      if (!renderSheet) {
        throw new Error('missing mobile sheet renderer');
      }
      renderSheet(content);
      return {
        close: () => renderSheet(null),
      };
    },
  },
}));

vi.mock('@/components/EcoModeInfoLabel', () => ({
  EcoModeInfoLabel: () => <span>Eco Mode</span>,
}));

vi.mock('@/components/SettingsPage/ModelsSection/PresetFormModal', () => ({
  PresetFormModal: () => null,
}));

vi.mock('@/components/Chatbox/logChatbox', () => ({
  buildInputboxModelSet: vi.fn(),
  logInputboxClick: vi.fn(),
  logInputboxDisplay: vi.fn(),
  logInputboxModelSwitch: vi.fn(),
  logSwitchMultiModel: vi.fn(),
}));

vi.mock('@/utils/modelLookup', () => ({
  findPreferredModelByKey: (models: Array<{ key: string; isEcoModel?: boolean }>, modelKey: string, preferEco: boolean) => {
    const matchedModels = models.filter(model => model.key === modelKey);
    if (preferEco) {
      return matchedModels.find(model => model.isEcoModel === true) ?? matchedModels[0];
    }
    return matchedModels.find(model => model.isEcoModel !== true) ?? matchedModels[0];
  },
  getContextScopedAgentModels: (models: unknown[]) => models,
  getMergedAgentModels: (runtimeModels: unknown[]) => runtimeModels,
  getDisplayAgentModels: (
    models: Array<{ key: string; isEcoModel?: boolean }>,
    preferEco: boolean,
  ) => {
    if (!preferEco) {
      return models.filter(model => model.isEcoModel !== true);
    }
    return models;
  },
}));

vi.mock('@/utils/thinkLevel', () => ({
  ensureCompatibleThinkLevel: () => 1,
  findClosestThinkLevel: () => 1,
  getDefaultThinkLevel: () => 1,
}));

vi.mock('@/utils/byokProviderLabel', () => ({
  getByokProviderLabel: () => undefined,
  getByokModelProviderLabel: (model: { providerLabel?: string }) => model.providerLabel,
}));

vi.mock('@/utils/modelIconMapping', () => ({
  getModelIcon: () => () => null,
  getModelIconByModelId: () => () => null,
}));

vi.mock('@/utils/motionVariants', () => ({
  motionVariants: {
    springScale: {
      enter: { transition: { duration: 0.3 } },
      exit: { transition: { duration: 0.3 } },
    },
  },
}));

vi.mock('@/utils/viewport', () => ({
  viewportStore: {
    isMobile: true,
  },
}));

vi.mock('@/utils/modelPresetUtils', () => ({
  formatMultiplier: (value: number) => `${value}x`,
  getPresetCostDisplay: () => undefined,
}));

vi.mock('@/utils/modelTranslations', () => ({
  getTranslatedModelField: (_modelKey: string, _field: string, remoteValue?: string) =>
    remoteValue ?? '',
}));

vi.mock('@/components/ModelSelector/modelDisplayName', () => ({
  formatCliBadge: (label: string) => `${label}-CLI`,
  formatModelDisplayName: (label: string, isEcoModel?: boolean) =>
    isEcoModel ? `${label} (Eco)` : label,
  getModelDisplayNameParts: (label: string, isEcoModel?: boolean, providerLabel?: string) => ({
    label,
    suffix: isEcoModel ? ' (Eco)' : providerLabel ? ` ${providerLabel}` : '',
  }),
}));

vi.mock('@/components/ModelSelector/modelOptionState', () => ({
  isSingleModelOptionDisabledInEcoMode: (
    option: { isEcoModel?: boolean },
    ecoModeEnabled: boolean,
  ) => ecoModeEnabled && option.isEcoModel !== true,
}));

vi.mock('@/components/ModelSelector/smartSuggestions', () => ({
  shouldAutoDisableSmartSuggestions: () => false,
}));

vi.mock('@verdent/design/icons', () => ({
  AiLightColorIcon: () => <span data-testid='auto-icon' />,
  ArrowDownAIcon: () => null,
  ArrowRightIcon: () => null,
  BalanceIcon: () => <span data-testid='preset-icon' />,
  CheckIcon: () => null,
  EditPlanWindowIcon: () => null,
  Fast1Icon: () => null,
  PlusAddIcon: () => null,
  SetUpFloatIcon: () => null,
  WarnFillingIcon: () => null,
}));

vi.mock('@verdent/design/v2', () => {
  const React = require('react') as typeof import('react');
  const PopoverContext = React.createContext<{
    isOpen: boolean;
    onOpenChange?: (open: boolean) => void;
    triggerRef?: React.RefObject<HTMLElement>;
    shouldCloseOnInteractOutside?: (element: Element) => boolean;
  }>({ isOpen: false });
  return {
    Button: ({ children, onPress }: { children?: React.ReactNode; onPress?: () => void }) => (
      <button type='button' onClick={onPress}>
        {children}
      </button>
    ),
    Checkbox: () => null,
    Modal: {
      confirm: vi.fn(),
    },
    OverlayScroll: React.forwardRef(function OverlayScroll(
      { children }: { children?: React.ReactNode },
      ref: React.ForwardedRef<{ getElement: () => HTMLDivElement | null }>,
    ) {
      const elementRef = React.useRef<HTMLDivElement>(null);
      React.useImperativeHandle(ref, () => ({
        getElement: () => elementRef.current,
      }));
      return <div ref={elementRef}>{children}</div>;
    }),
    Popover: ({
      children,
      isOpen = false,
      onOpenChange,
      updatePositionDeps,
      triggerRef,
      shouldCloseOnInteractOutside,
      motionProps,
      disableAnimation,
    }: {
      children?: React.ReactNode;
      isOpen?: boolean;
      onOpenChange?: (open: boolean) => void;
      updatePositionDeps?: unknown[];
      triggerRef?: React.RefObject<HTMLElement>;
      shouldCloseOnInteractOutside?: (element: Element) => boolean;
      motionProps?: {
        variants?: {
          enter?: { transition?: { duration?: number } };
          exit?: { transition?: { duration?: number } };
        };
      };
      disableAnimation?: boolean;
    }) => (
      <PopoverContext.Provider
        value={{ isOpen, onOpenChange, triggerRef, shouldCloseOnInteractOutside }}
      >
        <div
          data-testid='model-selector-popover'
          data-update-position-deps={updatePositionDeps?.join(',')}
          data-motion-enter-duration={motionProps?.variants?.enter?.transition?.duration}
          data-motion-exit-duration={motionProps?.variants?.exit?.transition?.duration}
          data-disable-animation={disableAnimation}
        >
          {children}
        </div>
      </PopoverContext.Provider>
    ),
    PopoverContent: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    PopoverTrigger: ({ children }: { children?: React.ReactNode }) => {
      const { isOpen, onOpenChange, triggerRef, shouldCloseOnInteractOutside } =
        React.useContext(PopoverContext);
      const child = React.Children.only(children) as React.ReactElement<{
        onClick?: (event: React.MouseEvent) => void;
      }>;
      return React.cloneElement(child, {
        ref: triggerRef,
        'aria-expanded': String(isOpen),
        onClick: event => {
          child.props.onClick?.(event);
          if (isOpen && shouldCloseOnInteractOutside?.(event.currentTarget)) {
            onOpenChange?.(true);
            return;
          }
          onOpenChange?.(!isOpen);
        },
      });
    },
    Switch: ({
      isSelected,
      isDisabled,
      onValueChange,
    }: {
      isSelected?: boolean;
      isDisabled?: boolean;
      onValueChange?: (value: boolean) => void;
    }) => (
      <button
        type='button'
        data-testid='eco-switch'
        data-selected={String(Boolean(isSelected))}
        disabled={isDisabled}
        onClick={() => onValueChange?.(!isSelected)}
      >
        switch
      </button>
    ),
    Tooltip: ({
      children,
      content,
      isDisabled,
    }: {
      children?: React.ReactNode;
      content?: React.ReactNode;
      isDisabled?: boolean;
    }) => (
      <span data-tooltip-disabled={String(Boolean(isDisabled))} style={{ display: 'contents' }}>
        {children}
        {(globalThis as { __renderTooltipContent?: boolean }).__renderTooltipContent && !isDisabled
          ? content
          : null}
      </span>
    ),
    cn: (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' '),
  };
});

const chatboxData = {
  agentModel: 'auto:lite',
  thinkLevel: 1,
  selection: {
    type: 'single' as const,
    id: 'auto:lite',
    thinkLevel: 1,
  },
  rawSelection: {
    type: 'single' as const,
    id: 'auto:lite',
    thinkLevel: 1,
  },
  modelTierSelection: 'free' as const,
  configedByUser: false,
  mode: 'normal',
  planModel: 'gpt-5',
  selectedMultiModels: [] as string[],
  multiModel: false,
  setUserConfiged: vi.fn(),
  clearSubscriptionTierSelection: vi.fn(),
  selectSubscriptionTier: vi.fn(),
  clearModelTierSelection: vi.fn(),
  applyDefaultModelTier: vi.fn(),
  selectAutoModel: vi.fn(),
  selectModelTier: vi.fn(),
  setSelection: vi.fn(),
  setMultiModel: vi.fn(),
  toggleMultiModelSelection: vi.fn(),
};

describe('AgentModelSelector configured models', () => {
  let container: HTMLDivElement;
  let sheetContainer: HTMLDivElement;
  let root: Root;
  let sheetRoot: Root;
  let resizeObserverCallbacks: ResizeObserverCallback[];
  let originalResizeObserver: typeof ResizeObserver | undefined;

  beforeEach(async () => {
    vi.resetModules();
    localStorage.clear();
    (globalThis as { __renderTooltipContent?: boolean }).__renderTooltipContent = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    resizeObserverCallbacks = [];
    originalResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        resizeObserverCallbacks.push(callback);
      }

      disconnect() {}

      observe() {}

      unobserve() {}
    } as typeof ResizeObserver;

    sheetContainer = document.createElement('div');
    document.body.appendChild(sheetContainer);
    sheetRoot = createRoot(sheetContainer);

    globalThis.__renderMobileSheet = (node: React.ReactNode) => {
      act(() => {
        sheetRoot.render(node);
      });
    };

    const { appController } = await import('@/models/AppController');
    const { viewportStore } = await import('@/utils/viewport');
    appController.user.isEcoMode = false;
    appController.user.subscribed = false;
    appController.user.hasActivePaidSubscription = undefined;
    appController.user.hasEcoModeDefaultSubscription = false;
    appController.settings.internal = undefined;
    viewportStore.isMobile = true;
  });

  afterEach(async () => {
    delete globalThis.__renderMobileSheet;
    delete (globalThis as { __renderTooltipContent?: boolean }).__renderTooltipContent;
    await act(async () => {
      root.unmount();
      sheetRoot.unmount();
    });
    container.remove();
    sheetContainer.remove();
    globalThis.ResizeObserver = originalResizeObserver as typeof ResizeObserver;
  });


  it('does not query hosted quotas when opening the mobile model selector', async () => {
    refreshAgentModelsForSelectorMock.mockClear();
    refreshUsageWindowsMock.mockClear();
    const { AgentModelSelector } = await import('./AgentModelSelector');

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={chatboxData as never} />);
    });

    const trigger = container.querySelector('button[aria-label="Switch AI model"]');
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(refreshAgentModelsForSelectorMock).toHaveBeenCalledTimes(1);
    expect(refreshUsageWindowsMock).not.toHaveBeenCalled();
  });

  it('logs the legacy dynamic target when selecting a desktop single model', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    viewportStore.isMobile = false;
    const { AgentModelSelector } = await import('./AgentModelSelector');

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={chatboxData as never} />);
    });

    const trigger = container.querySelector('button[aria-label="Switch AI model"]');
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const modelButton = [...container.querySelectorAll('button')]
      .filter(button => button.textContent?.includes('GPT-5'))
      .at(-1);
    expect(modelButton).not.toBeNull();

    await act(async () => {
      modelButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const { logInputboxClick } = await import('@/components/Chatbox/logChatbox');
    expect(logInputboxClick).toHaveBeenCalledWith('inputbox_model_gpt-5', {});
  });

  it('closes the desktop selector when its label is clicked again', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    viewportStore.isMobile = false;
    const { AgentModelSelector } = await import('./AgentModelSelector');

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={chatboxData as never} />);
    });

    const trigger = container.querySelector('button[aria-label="Switch AI model"]');
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(trigger?.getAttribute('aria-expanded')).not.toBe('false');

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');
  });

  it('removes both opening and closing animation from the desktop selector', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    viewportStore.isMobile = false;
    const { AgentModelSelector } = await import('./AgentModelSelector');

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={chatboxData as never} />);
    });

    const popover = container.querySelector('[data-testid="model-selector-popover"]');
    expect(popover?.getAttribute('data-disable-animation')).toBe('true');
    expect(popover?.getAttribute('data-motion-enter-duration')).toBeNull();
    expect(popover?.getAttribute('data-motion-exit-duration')).toBeNull();
  });

  it('hides the trigger tooltip while the desktop model list is open', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    viewportStore.isMobile = false;
    (globalThis as { __renderTooltipContent?: boolean }).__renderTooltipContent = true;
    const { AgentModelSelector } = await import('./AgentModelSelector');

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={chatboxData as never} />);
    });

    const trigger = container.querySelector('button[aria-label="Switch AI model"]');
    expect(trigger?.textContent).toContain('GPT-5');
    expect(trigger?.textContent).not.toContain('No subscription required.');

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(trigger?.getAttribute('aria-expanded')).toBe('true');
    expect(trigger?.textContent).not.toContain(
      'No subscription required. Your usage allowance resets each period.',
    );
    expect(trigger?.querySelector('[data-tooltip-disabled="true"]')).not.toBeNull();
  });




  it('does not apply a subscription default while viewing a historical conversation', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    const { appController } = await import('@/models/AppController');
    viewportStore.isMobile = false;
    appController.user.hasActivePaidSubscription = true;
    appController.user.hasPaidPlan = true;
    appController.user.hasEcoModeDefaultSubscription = true;
    chatboxData.applyDefaultModelTier.mockClear();
    const { AgentModelSelector } = await import('./AgentModelSelector');
    const historicalChatboxData = {
      ...chatboxData,
      agentModel: 'auto:balance',
      modelTierSelection: undefined,
      selection: {
        type: 'single' as const,
        id: 'auto:balance',
        thinkLevel: 1,
      },
      rawSelection: {
        type: 'single' as const,
        id: 'auto:balance',
        thinkLevel: 1,
      },
    };

    await act(async () => {
      root.render(
        <AgentModelSelector
          chatboxData={historicalChatboxData as never}
          applySubscriptionDefault={false}
        />,
      );
    });

    expect(chatboxData.applyDefaultModelTier).not.toHaveBeenCalled();
  });






  it('renders the selected BYOK provider with the secondary label style', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    viewportStore.isMobile = false;
    const { AgentModelSelector } = await import('./AgentModelSelector');
    const byokChatboxData = {
      ...chatboxData,
      modelTierSelection: undefined,
      agentModel: 'gpt-5',
      selection: {
        type: 'single' as const,
        id: 'gpt-5',
        thinkLevel: 1,
      },
      rawSelection: {
        type: 'single' as const,
        id: 'gpt-5',
        thinkLevel: 1,
      },
    };

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={byokChatboxData as never} />);
    });

    const primaryLabel = container.querySelector('span.font-medium.text-black-clear-65-v2');
    expect(primaryLabel?.textContent).toBe('GPT-5');
    expect(primaryLabel?.textContent).toBe('GPT-5');
    expect(container.querySelector('span.text-black-clear-45-v2')?.textContent?.trim()).toBe(
      'OpenAI',
    );
  });


  it('renders the selected CLI badge instead of its effort level', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    const { appController } = await import('@/models/AppController');
    viewportStore.isMobile = false;
    appController.agentModels.push({
      key: 'gpt-5.6-sol',
      label: 'GPT-5.6-Sol',
      icon: 'openai',
      enabled: true,
      isCustom: false,
      isEcoModel: false,
      supportsImages: true,
      source: 'cli',
      cliAgentDisplayName: 'Codex',
      supportsReasoningEffort: true,
      reasoningLevels: [{ level: 1, label: 'Low' }],
      defaultReasoningLevel: 1,
    } as never);
    const { AgentModelSelector } = await import('./AgentModelSelector');
    const cliChatboxData = {
      ...chatboxData,
      modelTierSelection: undefined,
      agentModel: 'gpt-5.6-sol',
      selection: {
        type: 'single' as const,
        id: 'gpt-5.6-sol',
        thinkLevel: 1,
      },
      rawSelection: {
        type: 'single' as const,
        id: 'gpt-5.6-sol',
        thinkLevel: 1,
      },
    };

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={cliChatboxData as never} />);
    });

    expect(container.querySelector('span.font-medium.text-black-clear-65-v2')?.textContent).toBe(
      'GPT-5.6-Sol',
    );
    expect(container.querySelector('span.text-black-clear-45-v2')?.textContent?.trim()).toBe(
      'Codex-CLI',
    );
  });

  it('does not force popover reposition when an ancestor layout changes', async () => {
    const { viewportStore } = await import('@/utils/viewport');
    viewportStore.isMobile = false;
    const { AgentModelSelector } = await import('./AgentModelSelector');

    await act(async () => {
      root.render(<AgentModelSelector chatboxData={chatboxData as never} />);
    });

    const trigger = container.querySelector('button[aria-label="Switch AI model"]');
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(resizeObserverCallbacks).toHaveLength(0);
    expect(
      container
        .querySelector('[data-testid="model-selector-popover"]')
        ?.getAttribute('data-update-position-deps'),
    ).toBeNull();
  });

});
