import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ByokCatalogModel, ByokProviderCatalogEntry } from '@verdent/main/types';

const mocks = vi.hoisted(() => ({
  ipcService: {
    byok: {
      listProviderModelsByKey: vi.fn(),
    },
    file: {
      openExternal: vi.fn(),
    },
  },
}));

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

function renderTransValue(props: {
  children?: React.ReactNode;
  id?: string;
  message?: string;
}): React.ReactNode {
  return props.children ?? props.id ?? props.message ?? null;
}

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
  Trans: (props: { children?: React.ReactNode; id?: string; message?: string }) => (
    <>{renderTransValue(props)}</>
  ),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: (props: { children?: React.ReactNode; id?: string; message?: string }) => (
    <>{renderTransValue(props)}</>
  ),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

function MockSelect({
  children,
  selectedKeys,
  onSelectionChange,
  isDisabled,
}: {
  children?: React.ReactNode;
  selectedKeys?: Iterable<React.Key>;
  onSelectionChange?: (keys: Set<React.Key>) => void;
  isDisabled?: boolean;
}) {
  const options = React.Children.toArray(children) as Array<
    React.ReactElement<{ children?: React.ReactNode; textValue?: string }>
  >;
  const selectedKey = Array.from(selectedKeys ?? [])[0] as string | undefined;

  return (
    <select
      value={selectedKey ?? ''}
      disabled={isDisabled}
      onChange={event => onSelectionChange?.(new Set([event.target.value]))}
    >
      <option value='' />
      {options.map(option => (
        <option key={String(option.key)} value={String(option.key)}>
          {option.props.textValue ?? option.key}
        </option>
      ))}
    </select>
  );
}

vi.mock('@verdent/design', () => ({
  Input: ({
    value,
    placeholder,
    isDisabled,
    onValueChange,
  }: {
    value?: string;
    placeholder?: string;
    isDisabled?: boolean;
    onValueChange?: (value: string) => void;
  }) => (
    <input
      value={value ?? ''}
      placeholder={placeholder}
      disabled={isDisabled}
      onChange={event => onValueChange?.(event.target.value)}
    />
  ),
  Select: MockSelect,
  SelectWithTestId: MockSelect,
  SelectItem: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@verdent/design/v2', () => ({
  Button: React.forwardRef<
    HTMLButtonElement,
    {
      children?: React.ReactNode;
      onPress?: () => void;
      isDisabled?: boolean;
      'aria-label'?: string;
      'data-testid'?: string;
    }
  >(({ children, onPress, isDisabled, ...props }, ref) => (
    <button ref={ref} type='button' onClick={onPress} disabled={isDisabled} {...props}>
      {children}
    </button>
  )),
  Input: ({
    value,
    placeholder,
    isDisabled,
    onValueChange,
  }: {
    value?: string;
    placeholder?: string;
    isDisabled?: boolean;
    onValueChange?: (value: string) => void;
  }) => (
    <input
      value={value ?? ''}
      placeholder={placeholder}
      disabled={isDisabled}
      onChange={event => onValueChange?.(event.target.value)}
    />
  ),
  Select: MockSelect,
  SelectItem: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  Popover: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  MessageItem: ({ content }: { content?: React.ReactNode }) => <div>{content}</div>,
  Modal: ({
    children,
    isOpen,
    header,
    confirmText,
    cancelText,
    onConfirm,
    onCancel,
    confirmButtonProps,
    classNames,
  }: {
    children?: React.ReactNode;
    isOpen?: boolean;
    header?: React.ReactNode;
    confirmText?: React.ReactNode;
    cancelText?: React.ReactNode;
    onConfirm?: () => void;
    onCancel?: () => void;
    confirmButtonProps?: { isDisabled?: boolean };
    classNames?: { base?: string; body?: string };
  }) =>
    isOpen ? (
      <div data-testid='design-modal' className={classNames?.base}>
        <div data-testid='design-modal-header'>{header}</div>
        <div data-testid='design-modal-body' className={classNames?.body}>
          {children}
        </div>
        <div data-testid='design-modal-footer'>
          <button type='button' onClick={onCancel}>
            {cancelText}
          </button>
          <button type='button' onClick={onConfirm} disabled={confirmButtonProps?.isDisabled}>
            {confirmText}
          </button>
        </div>
      </div>
    ) : null,
  Checkbox: ({
    isSelected,
  }: {
    isSelected?: boolean;
    isReadOnly?: boolean;
    size?: string;
    className?: string;
  }) => <input type='checkbox' readOnly checked={isSelected} />,
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

vi.mock('@verdent/design/icons', () => ({
  WarnFillingIcon: (props: { className?: string }) => <span {...props}>warn</span>,
  CheckIcon: (props: { className?: string }) => <span {...props}>check</span>,
  ClosureIcon: (props: { className?: string }) => <span {...props}>close</span>,
  NotSelectedIcon: (props: { className?: string }) => <span {...props}>not selected</span>,
  PlusAddIcon: (props: { className?: string }) => <span {...props}>plus</span>,
  SearchIcon: (props: { className?: string }) => <span {...props}>search</span>,
  SelectedOkIcon: (props: { className?: string }) => <span {...props}>selected</span>,
  ArrowDownAIcon: (props: { className?: string }) => <span {...props}>down</span>,
  ArrowUpAIcon: (props: { className?: string }) => <span {...props}>up</span>,
}));

vi.mock('@/utils/modelIconMapping', () => ({
  getModelIconByModelId: () => (props: { className?: string }) => <span {...props}>icon</span>,
}));

vi.mock('../../../generated/icons', () => ({
  LspSearchCloseIcon: (props: { className?: string }) => <span {...props}>close</span>,
}));

vi.mock('../../../services/IPCService', () => ({
  ipcService: mocks.ipcService,
}));

import { ApiKeyModal } from './ApiKeyModal';

function buildModel(modelId: string, label: string): ByokCatalogModel {
  return {
    modelId,
    label,
    icon: 'openai',
  };
}

describe('ApiKeyModal', () => {
  let container: HTMLDivElement;
  let root: Root;

  const catalog: ByokProviderCatalogEntry[] = [
    {
      type: 'openai',
      label: 'OpenAI',
      icon: 'openai',
      apiKeyLabel: 'OpenAI API key',
      defaultBaseUrl: 'https://api.openai.com/v1',
      models: [
        buildModel('catalog-default', 'Catalog Default'),
        buildModel('catalog-fallback', 'Catalog Fallback'),
      ],
    },
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  function selectProvider(type: string) {
    const provider = container.querySelector(
      `[data-testid="api-key-modal-provider-${type}"]`,
    );
    expect(provider).toBeTruthy();
    provider!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    mocks.ipcService.byok.listProviderModelsByKey.mockReset();
    mocks.ipcService.file.openExternal.mockReset();
  });

  it('loads the default model list from provider API and shows only the latest 10 models', async () => {
    const liveModels = Array.from({ length: 12 }, (_, index) =>
      buildModel(`gpt-live-${index + 1}`, `Live Model ${index + 1}`),
    );
    mocks.ipcService.byok.listProviderModelsByKey.mockResolvedValue(liveModels);

    act(() => {
      root.render(
        <ApiKeyModal
          isOpen
          onClose={() => undefined}
          onSubmit={vi.fn()}
          provider={null}
          catalog={catalog}
        />,
      );
    });

    act(() => {
      selectProvider('openai');
    });

    const apiKeyInput = container.querySelector('input[placeholder="Enter"]');
    expect(apiKeyInput).toBeTruthy();

    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      valueSetter?.call(apiKeyInput, 'sk-live-key');
      apiKeyInput!.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(650);
      await Promise.resolve();
    });

    expect(mocks.ipcService.byok.listProviderModelsByKey).toHaveBeenCalledWith(
      'openai',
      'sk-live-key',
      'https://api.openai.com/v1',
    );

    const modelTrigger = container.querySelector(
      '[data-testid="api-key-modal-model-selector-trigger"]',
    );
    expect(modelTrigger).toBeTruthy();

    act(() => {
      modelTrigger!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('Live Model 1');
    expect(container.textContent).toContain('Live Model 10');
    expect(
      container.querySelector('[data-testid="api-key-modal-button-gpt-live-11"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="api-key-modal-button-gpt-live-12"]'),
    ).toBeNull();
    expect(container.textContent).not.toContain('Catalog Default');

    const saveButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === 'Save',
    );
    expect(saveButton?.hasAttribute('disabled')).toBe(true);
  });

  it('falls back to configured catalog models when the provider API list fails', async () => {
    mocks.ipcService.byok.listProviderModelsByKey.mockRejectedValue(new Error('network failed'));

    act(() => {
      root.render(
        <ApiKeyModal
          isOpen
          onClose={() => undefined}
          onSubmit={vi.fn()}
          provider={null}
          catalog={catalog}
        />,
      );
    });

    act(() => {
      selectProvider('openai');
    });

    const apiKeyInput = container.querySelector('input[placeholder="Enter"]');
    expect(apiKeyInput).toBeTruthy();

    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      valueSetter?.call(apiKeyInput, 'sk-live-key');
      apiKeyInput!.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(650);
      await Promise.resolve();
      await Promise.resolve();
    });

    const modelTrigger = container.querySelector(
      '[data-testid="api-key-modal-model-selector-trigger"]',
    );
    expect(modelTrigger).toBeTruthy();

    act(() => {
      modelTrigger!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('Catalog Default');
    expect(container.textContent).toContain('Catalog Fallback');
    expect(container.textContent).not.toContain('network failed');
  });

  it('marks unmatched provider models as basic adaptation and saves safe capabilities', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    mocks.ipcService.byok.listProviderModelsByKey.mockResolvedValue([
      {
        ...buildModel('provider-new-model', 'Provider New Model'),
        contextWindow: '256K',
        rawContextWindow: 256_000,
        defaultMaxOutputTokens: 32_000,
        allowThinking: false,
        capabilitySources: {
          contextWindow: 'default',
          maxOutputTokens: 'default',
          supportsThinking: 'default',
        },
      },
    ]);

    act(() => {
      root.render(
        <ApiKeyModal
          isOpen
          onClose={() => undefined}
          onSubmit={onSubmit}
          provider={null}
          catalog={catalog}
        />,
      );
    });

    act(() => {
      selectProvider('openai');
    });

    const apiKeyInput = container.querySelector('input[placeholder="Enter"]');
    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      valueSetter?.call(apiKeyInput, 'sk-live-key');
      apiKeyInput!.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
      vi.advanceTimersByTime(650);
      await Promise.resolve();
      await Promise.resolve();
    });

    const modelOption = container.querySelector(
      '[data-testid="api-key-modal-button-provider-new-model"]',
    );
    expect(modelOption).toBeTruthy();

    act(() => {
      modelOption!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('Not fully adapted');
    expect(container.textContent).toContain('Basic adaptation');
    expect(container.textContent).toContain('Provider New Model has not been fully adapted yet');

    const saveButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === 'Save',
    );
    await act(async () => {
      saveButton!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        modelIds: ['provider-new-model'],
        models: [
          expect.objectContaining({
            modelId: 'provider-new-model',
            contextWindow: '200K',
            rawContextWindow: 200_000,
            allowThinking: false,
            defaultMaxOutputTokens: 32_000,
            isBasicAdaptation: true,
          }),
        ],
      }),
    );
  });

  it('matches OpenRouter free variants to catalog capabilities before saving', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const openRouterCatalog: ByokProviderCatalogEntry[] = [
      {
        type: 'openrouter',
        label: 'OpenRouter',
        icon: 'openrouter',
        models: [
          {
            modelId: 'glm-5.2',
            label: 'GLM-5.2',
            icon: 'zai',
            contextWindow: '1M',
            rawContextWindow: 1_000_000,
            defaultMaxOutputTokens: 32_000,
            allowThinking: true,
            reasoningLevels: [
              { level: 0, label: 'None' },
              { level: 1, label: 'Low' },
              { level: 2, label: 'Medium' },
              { level: 3, label: 'High' },
              { level: 5, label: 'Max' },
            ],
          },
        ],
      },
    ];
    mocks.ipcService.byok.listProviderModelsByKey.mockResolvedValue([
      {
        ...buildModel('z-ai/glm-5.2:free', 'Z.ai: GLM 5.2 (free)'),
        contextWindow: '256K',
        rawContextWindow: 256_000,
        allowThinking: true,
        reasoningLevels: [
          { level: 0, label: 'None' },
          { level: 1, label: 'Low' },
          { level: 2, label: 'Medium' },
          { level: 3, label: 'High' },
          { level: 5, label: 'Max' },
        ],
        capabilitySources: {
          contextWindow: 'provider-api',
          supportsThinking: 'provider-api',
          reasoningLevels: 'config-model-list',
        },
      },
    ]);

    act(() => {
      root.render(
        <ApiKeyModal
          isOpen
          onClose={() => undefined}
          onSubmit={onSubmit}
          provider={null}
          catalog={openRouterCatalog}
        />,
      );
    });

    act(() => {
      selectProvider('openrouter');
    });

    const apiKeyInput = container.querySelector('input[placeholder="Enter"]');
    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      valueSetter?.call(apiKeyInput, 'sk-or-test-key');
      apiKeyInput!.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
      vi.advanceTimersByTime(650);
      await Promise.resolve();
      await Promise.resolve();
    });

    const modelOption = container.querySelector(
      '[data-testid="api-key-modal-button-z-ai/glm-5.2:free"]',
    );
    expect(modelOption).toBeTruthy();

    act(() => {
      modelOption!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const saveButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === 'Save',
    );
    await act(async () => {
      saveButton!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        modelIds: ['z-ai/glm-5.2:free'],
        models: [
          expect.objectContaining({
            modelId: 'z-ai/glm-5.2:free',
            contextWindow: '256K',
            rawContextWindow: 256_000,
            allowThinking: true,
            reasoningLevels: [
              { level: 0, label: 'None' },
              { level: 1, label: 'Low' },
              { level: 2, label: 'Medium' },
              { level: 3, label: 'High' },
              { level: 5, label: 'Max' },
            ],
            capabilitySources: expect.objectContaining({
              contextWindow: 'provider-api',
              supportsThinking: 'provider-api',
            }),
          }),
        ],
      }),
    );
  });

  it('matches OpenRouter DeepSeek MMDD aliases before saving', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const reasoningLevels = [
      { level: 1, label: 'Low' },
      { level: 3, label: 'High' },
      { level: 5, label: 'Max' },
    ];
    const openRouterCatalog: ByokProviderCatalogEntry[] = [
      {
        type: 'openrouter',
        label: 'OpenRouter',
        icon: 'openrouter',
        models: [
          {
            modelId: 'deepseek-v4-flash',
            label: 'DeepSeek-V4-Flash-0731',
            icon: 'deepseek',
            allowThinking: true,
            reasoningLevels,
          },
          {
            modelId: 'deepseek-v4-pro',
            label: 'DeepSeek-V4-Pro-0813',
            icon: 'deepseek',
            allowThinking: true,
            reasoningLevels,
          },
        ],
      },
    ];
    mocks.ipcService.byok.listProviderModelsByKey.mockResolvedValue([
      {
        ...buildModel(
          'deepseek/deepseek-v4-flash-0731',
          'DeepSeek: DeepSeek V4 Flash 0731',
        ),
        contextWindow: '1311K',
        rawContextWindow: 1_310_720,
        allowThinking: true,
        reasoningLevels,
      },
      {
        ...buildModel('deepseek/deepseek-v4-pro-0813', 'DeepSeek: DeepSeek V4 Pro 0813'),
        contextWindow: '1049K',
        rawContextWindow: 1_048_576,
        allowThinking: true,
        reasoningLevels,
      },
    ]);

    act(() => {
      root.render(
        <ApiKeyModal
          isOpen
          onClose={() => undefined}
          onSubmit={onSubmit}
          provider={null}
          catalog={openRouterCatalog}
        />,
      );
    });

    act(() => {
      selectProvider('openrouter');
    });

    const apiKeyInput = container.querySelector('input[placeholder="Enter"]');
    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      valueSetter?.call(apiKeyInput, 'sk-or-test-key');
      apiKeyInput!.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
      vi.advanceTimersByTime(650);
      await Promise.resolve();
      await Promise.resolve();
    });

    for (const modelId of [
      'deepseek/deepseek-v4-flash-0731',
      'deepseek/deepseek-v4-pro-0813',
    ]) {
      const modelOption = container.querySelector(`[data-testid="api-key-modal-button-${modelId}"]`);
      expect(modelOption).toBeTruthy();
      act(() => {
        modelOption!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    }

    const saveButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === 'Save',
    );
    await act(async () => {
      saveButton!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        modelIds: [
          'deepseek/deepseek-v4-flash-0731',
          'deepseek/deepseek-v4-pro-0813',
        ],
        models: [
          expect.objectContaining({
            modelId: 'deepseek/deepseek-v4-flash-0731',
            contextWindow: '1311K',
            rawContextWindow: 1_310_720,
            allowThinking: true,
            reasoningLevels,
          }),
          expect.objectContaining({
            modelId: 'deepseek/deepseek-v4-pro-0813',
            contextWindow: '1049K',
            rawContextWindow: 1_048_576,
            allowThinking: true,
            reasoningLevels,
          }),
        ],
      }),
    );
  });

  it('keeps the modal body scrollable without adding artificial bottom height', () => {
    act(() => {
      root.render(
        <ApiKeyModal
          isOpen
          onClose={() => undefined}
          onSubmit={vi.fn()}
          provider={null}
          catalog={catalog}
        />,
      );
    });

    const modal = container.querySelector('[data-testid="design-modal"]');
    const modalBody = container.querySelector('[data-testid="design-modal-body"]');

    expect(modal?.getAttribute('class') ?? '').not.toContain('overflow-visible');
    expect(modalBody?.getAttribute('class') ?? '').not.toContain('overflow-visible');
    expect(container.querySelector('.h-16.shrink-0')).toBeNull();
  });
});
