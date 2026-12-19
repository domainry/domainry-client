import { i18n } from '@lingui/core';
import QRCode from 'qrcode';
import type React from 'react';
import { act } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  acquireContainer: vi.fn(),
  approvePairingCode: vi.fn(),
  clearChannelError: vi.fn(),
  connectLineManagerBot: vi.fn(),
  gatewayRefresh: vi.fn(),
  getChannel: vi.fn(() => undefined),
  openExternal: vi.fn(),
  registerLineManagerBot: vi.fn(),
  removeChannel: vi.fn(),
  registerFeishuApp: vi.fn(),
  telemetryLog: vi.fn(),
}));

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('@lingui/react', async importOriginal => {
  const actual = await importOriginal<typeof import('@lingui/react')>();
  return {
    ...actual,
    Trans: (props: React.ComponentProps<typeof actual.Trans>) => (
      <actual.I18nProvider i18n={i18n}>
        <actual.Trans {...props} />
      </actual.I18nProvider>
    ),
    useLingui: () => ({}),
  };
});

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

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
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    isDisabled,
    onPress,
  }: {
    children?: React.ReactNode;
    isDisabled?: boolean;
    onPress?: () => void;
  }) => (
    <button type='button' disabled={isDisabled} onClick={onPress}>
      {children}
    </button>
  ),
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
  LoadingLottie: () => <span data-testid='loading-lottie' />,
  Tooltip: ({
    children,
    content,
    triggerClassName,
  }: {
    children?: React.ReactNode;
    content?: React.ReactNode;
    triggerClassName?: string;
  }) => (
    <span
      className={triggerClassName}
      data-tooltip-content={typeof content === 'string' ? content : undefined}
    >
      {children}
    </span>
  ),
  Popover: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  PopoverTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../common/PopoverMenu', () => ({
  MenuItem: ({
    disabled,
    label,
    onClick,
  }: {
    disabled?: boolean;
    label?: React.ReactNode;
    onClick?: () => void;
  }) => (
    <button type='button' disabled={disabled} onClick={onClick}>
      {label}
    </button>
  ),
  MenuPopoverContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

vi.mock('../../models/AppController', () => ({
  appController: {
    closeManagerChannelSetup: vi.fn(),
    gateway: {
      bindingsConfig: {
        conversationBindings: [],
        managerBots: [],
      },
      clearChannelError: mocks.clearChannelError,
      clearPendingPairingsByChannel: vi.fn(),
      completePendingPairing: vi.fn(),
      disconnectManagerBot: vi.fn(),
      getChannel: mocks.getChannel,
      markPendingPairingApproved: vi.fn(),
      pendingPairingChannels: [],
      refresh: mocks.gatewayRefresh,
      resetChannelState: vi.fn(),
    },
    managerSession: {
      managerSessions: [
        { id: 'manager-a', name: 'Manager A', gatewayChannelId: null },
        { id: 'manager-b', name: 'Manager B', gatewayChannelId: null },
      ],
      managerSidebarSessions: [],
      session: { id: 'manager-a', name: 'Manager A', gatewayChannelId: null },
      waitAndOpenGatewayChannelByPairingId: vi.fn(),
    },
    user: {
      currentContext: { type: 'personal' },
    },
  },
}));

vi.mock('../../models/PersonalizationStore', () => ({
  personalizationStore: {
    avatarColor: 'blue',
    customAvatar: null,
    getSessionAvatar: vi.fn(() => null),
    getSessionRoleName: vi.fn(() => ''),
    roleName: 'Manager',
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => vi.fn()),
  },
  ipcService: {
    file: {
      openExternal: mocks.openExternal,
    },
    gateway: {
      approvePairingCode: mocks.approvePairingCode,
      checkFeishuPostConnectReady: vi.fn(),
      connectLineManagerBot: mocks.connectLineManagerBot,
      pair: vi.fn(),
      registerFeishuApp: mocks.registerFeishuApp,
      registerLineManagerBot: mocks.registerLineManagerBot,
      removeChannel: mocks.removeChannel,
    },
  },
}));

vi.mock('../../services/ContainerStatus', () => ({
  acquireContainer: mocks.acquireContainer,
}));

vi.mock('../../services/TelemetryService', () => ({
  telemetryService: {
    log: mocks.telemetryLog,
  },
}));

vi.mock('../Motion', () => ({
  Motion: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../SettingsPage/PresetAvatar', () => ({
  DEFAULT_PRESET_AVATAR: 'bear',
  PresetAvatar: () => <span data-testid='preset-avatar' />,
}));

vi.mock('./channelSetupMeta', () => {
  const Icon = () => <span data-testid='channel-icon' />;
  return {
    CHANNEL_SETUP_META: {
      discord: { guide: null, icon: Icon, label: 'Discord' },
      feishu: { guide: null, icon: Icon, label: 'Feishu' },
      line: { guide: null, icon: Icon, label: 'LINE' },
      slack: { guide: null, icon: Icon, label: 'Slack' },
      telegram: { guide: null, icon: Icon, label: 'Telegram' },
    },
  };
});

vi.mock('../SettingsPage/DiscordSetupGuide', () => ({
  DiscordSetupGuide: () => <div />,
}));

vi.mock('../SettingsPage/TelegramSetupGuide', () => ({
  TelegramSetupGuide: () => <div />,
}));

vi.mock('../GatewayPairingBotLink', () => ({
  GatewayPairingBotLink: () => <span />,
}));

vi.mock('../GuideCopyButton', () => ({
  GuideCopyButton: ({ onPress }: { onPress?: () => void }) => (
    <button type='button' onClick={onPress}>
      copy
    </button>
  ),
}));

vi.mock('../GuideOpenButton', () => ({
  GuideOpenButton: ({ label, onPress }: { label: string; onPress?: () => void }) => (
    <button type='button' onClick={onPress}>
      {label}
    </button>
  ),
}));

vi.mock('../RichTextEditor/ImageAttachment/ImagePreviewModal', () => ({
  ImagePreviewModal: ({
    images,
    initialImageId,
  }: {
    images: Array<{ id: string; name: string; objectUrl: string }>;
    initialImageId?: string;
  }) =>
    createPortal(
      <div role='dialog' aria-label='Image preview' data-initial-image-id={initialImageId}>
        {images.map(image => (
          <img key={image.id} src={image.objectUrl} alt={image.name} />
        ))}
      </div>,
      document.body,
    ),
}));

vi.mock('../Toast', () => ({
  toastController: {
    success: vi.fn(),
  },
}));

import { appController } from '../../models/AppController';
import { LogEntry } from '../../services/LogEntry';
import lineFollowStep1Img from '../../assets/guide-steps/line-follow-step-1-redacted.png';
import lineFollowStep2Img from '../../assets/guide-steps/line-follow-step-2.png';
import lineFollowStep3Img from '../../assets/guide-steps/line-follow-step-3.jpg';
import lineFollowStep4Img from '../../assets/guide-steps/line-follow-step-4.png';
import lineFollowStep5Img from '../../assets/guide-steps/line-follow-step-5.png';
import lineFollowStep6Img from '../../assets/guide-steps/line-follow-step-6.png';
import lineFollowStep7Img from '../../assets/guide-steps/line-follow-step-7.png';
import { ChannelSetupPanel } from './ChannelSetupPanel';

function getButtonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find(element =>
    element.textContent?.includes(text),
  );
  if (!button) {
    throw new Error(`Button not found: ${text}`);
  }
  return button;
}

function changeInputValue(input: HTMLInputElement, value: string): void {
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  valueSetter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('ChannelSetupPanel LINE setup', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    mocks.getChannel.mockReturnValue(undefined);
    mocks.connectLineManagerBot.mockResolvedValue({
      destinationBotUserId: 'U_REAL_BOT',
      basicId: '@verdent_test',
      displayName: 'Verdent Test',
      managerSessionId: 'manager-a',
    });
    mocks.registerLineManagerBot.mockResolvedValue(undefined);
    mocks.gatewayRefresh.mockResolvedValue(undefined);
    mocks.acquireContainer.mockResolvedValue(undefined);
    appController.gateway.bindingsConfig = {
      version: 1,
      conversationBindings: [],
      managerBots: [],
    };
    appController.gateway.pendingPairingChannels = [];
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('requires both LINE credentials and shows where to find them in LINE Console', async () => {
    await act(async () => {
      root.render(<ChannelSetupPanel channelType='line' onClose={() => {}} />);
    });

    const accessTokenInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Channel Access Token"]',
    );
    const channelSecretInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Channel Secret"]',
    );

    expect(accessTokenInput).toBeTruthy();
    expect(channelSecretInput).toBeTruthy();
    expect(
      container.querySelector(
        'button[aria-label="Preview LINE Channel Secret"]',
      ),
    ).toBeTruthy();
    expect(
      container.querySelector(
        'button[aria-label="Preview LINE Channel Access Token"]',
      ),
    ).toBeTruthy();
    expect(container.textContent).toContain('turn off Auto-response messages');
    expect(
      container.querySelector(
        'button[aria-label="Preview LINE Auto-response messages"]',
      ),
    ).toBeTruthy();
    const followGuideButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="View Messaging API setup guide"]',
    );
    expect(followGuideButton).toBeTruthy();
    expect(followGuideButton?.textContent).toContain('View Messaging API setup guide');
    expect(followGuideButton?.closest('[data-tooltip-content]')).toBeNull();
    await act(async () => {
      followGuideButton?.click();
    });
    const previewDialog = document.querySelector('[role="dialog"]');
    expect(previewDialog?.getAttribute('data-initial-image-id')).toBe('line-setup-step-1');
    const previewImages = Array.from(previewDialog?.querySelectorAll('img') ?? []);
    expect(previewImages.map(image => image.getAttribute('src'))).toEqual([
      lineFollowStep1Img,
      lineFollowStep2Img,
      lineFollowStep3Img,
      lineFollowStep4Img,
      lineFollowStep5Img,
      lineFollowStep6Img,
      lineFollowStep7Img,
    ]);
    expect(previewImages.map(image => image.alt)).toEqual([
      'LINE setup step 1: Create a new provider',
      'LINE setup step 2: Create a Messaging API channel',
      'LINE setup step 3: Finish creating the LINE official account',
      'LINE setup step 4: Enable Messaging API in LINE Official Account Manager',
      'LINE setup step 5: Open the Messaging API channel',
      'LINE setup step 6: Open the channel’s Messaging API settings',
      'LINE setup step 7: Issue a long-lived channel access token',
    ]);
    await act(async () => {
      getButtonByText(container, 'Open LINE Official Account Manager').click();
    });
    expect(mocks.openExternal).toHaveBeenCalledWith('https://manager.line.biz/');
    expect(container.textContent).not.toContain('Set this fixed Webhook URL');
    expect(getButtonByText(container, 'Connect').disabled).toBe(true);

    await act(async () => {
      changeInputValue(accessTokenInput!, 'line-access-token');
      changeInputValue(channelSecretInput!, 'line-channel-secret');
    });

    expect(getButtonByText(container, 'Connect').disabled).toBe(false);
  });

  it('continues from LINE webhook settings into the shared pairing form', async () => {
    const onClose = vi.fn();
    mocks.gatewayRefresh.mockImplementationOnce(async () => {
      appController.gateway.bindingsConfig.managerBots = [
        ['U_OLD_BOT', '@old_bot'],
        ['U_REAL_BOT', '@verdent_test'],
      ].map(([accountId, basicId]) => ({
        id: `bot_line_${accountId}_manager-a`,
        accountId,
        channelType: 'line',
        config: { externalRelay: 'deck-integration', basicId },
        displayName: basicId,
        managerSessionId: 'manager-a',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      }));
    });
    await act(async () => {
      root.render(<ChannelSetupPanel channelType='line' onClose={onClose} />);
    });

    const accessTokenInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Channel Access Token"]',
    );
    const channelSecretInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Channel Secret"]',
    );

    await act(async () => {
      changeInputValue(accessTokenInput!, 'line-access-token');
      changeInputValue(channelSecretInput!, 'line-channel-secret');
    });
    await act(async () => {
      getButtonByText(container, 'Connect').click();
    });

    expect(mocks.connectLineManagerBot).toHaveBeenCalledWith(
      'manager-a',
      'line-access-token',
      'line-channel-secret',
    );
    expect(mocks.registerLineManagerBot).not.toHaveBeenCalled();
    expect(mocks.gatewayRefresh).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain('Preview mode');
    expect(container.textContent).not.toContain('Connected LINE bot');
    expect(container.textContent).not.toContain('@verdent_test');
    expect(container.textContent).not.toContain('U_REAL_BOT');
    expect(container.textContent).not.toContain('Webhook URL configured and verified');
    expect(container.textContent).not.toContain('https://im.verdent.ai/webhooks/line');
    expect(container.textContent).toContain('Enable webhooks and redelivery');
    expect(
      container.querySelector('button[aria-label="Preview LINE webhooks and redelivery"]'),
    ).toBeTruthy();
    expect(container.textContent).toContain('Allow your bot to join group chats');
    expect(container.textContent).toContain(
      'In Messaging API settings, turn on Allow bot to join group chats.',
    );
    expect(container.textContent).not.toContain('Open LINE Official Account Manager');
    expect(
      container.querySelector('button[aria-label="Preview LINE group chat invitations"]'),
    ).toBeNull();
    expect(
      container.querySelector('input[placeholder="Enter the verification code below."]'),
    ).toBeNull();

    const generateQrCode = vi.spyOn(QRCode, 'toDataURL');
    await act(async () => {
      getButtonByText(container, 'I enabled all settings — Continue').click();
    });
    await act(async () => {
      await generateQrCode.mock.results[0]?.value;
    });
    generateQrCode.mockRestore();
    expect(
      container.querySelector('input[placeholder="Enter the verification code below."]'),
    ).toBeTruthy();
    expect(
      container.querySelector<HTMLImageElement>(
        'img[alt="Scan with LINE to add this bot as a friend"]',
      )?.src,
    ).toMatch(/^data:image\/png;base64,/);
    await act(async () => {
      getButtonByText(container, 'Open in LINE').click();
    });
    expect(mocks.openExternal).toHaveBeenCalledWith('https://line.me/R/ti/p/%40verdent_test');
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    {
      code: 'LINE_CONNECT_INVALID_REQUEST',
      title: 'Some required information is missing',
      description:
        'Check your Manager selection, Channel secret, and Channel access token, then try again.',
    },
    {
      code: 'LINE_CHANNEL_ACCESS_TOKEN_INVALID',
      title: 'Couldn’t verify the Channel access token',
      description:
        'The Channel access token is incorrect or no longer valid. Copy a valid token from LINE Developers Console and try again.',
    },
    {
      code: 'LINE_CHANNEL_ACCESS_DENIED',
      title: 'LINE denied access',
      description:
        'Check that Messaging API is enabled and that your LINE account has permission to manage this channel, then try again.',
    },
    {
      code: 'LINE_BOT_ALREADY_CONNECTED',
      title: 'This LINE bot is already connected',
      description:
        'This bot is linked to another Verdent account. Disconnect it from that account or use another bot.',
    },
    {
      code: 'LINE_API_UNAVAILABLE',
      title: 'LINE is temporarily unavailable',
      description: 'We couldn’t reach LINE right now. Wait a few minutes and try again.',
    },
    {
      code: 'LINE_CONNECT_FAILED',
      title: 'Couldn’t connect your LINE bot',
      description:
        'Something went wrong while saving the connection. Try again later. If the problem continues, contact support@verdent.ai.',
    },
  ])('shows frontend-owned copy for $code', async ({ code, title, description }) => {
    mocks.connectLineManagerBot.mockRejectedValueOnce(
      Object.assign(new Error('backend diagnostic detail'), { errorCode: code }),
    );
    await act(async () => {
      root.render(<ChannelSetupPanel channelType='line' onClose={() => {}} />);
    });

    const accessTokenInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Channel Access Token"]',
    );
    const channelSecretInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Channel Secret"]',
    );
    await act(async () => {
      changeInputValue(accessTokenInput!, 'line-access-token');
      changeInputValue(channelSecretInput!, 'line-channel-secret');
      getButtonByText(container, 'Connect').click();
    });

    expect(container.textContent).toContain(title);
    expect(container.textContent).toContain(description);
    expect(container.textContent).not.toContain('backend diagnostic detail');
  });

  it('restores an existing LINE bot directly into pairing and synchronizes its pending code', async () => {
    appController.gateway.bindingsConfig = {
      version: 1,
      conversationBindings: [],
      managerBots: [
        {
          id: 'line-bot-manager-a',
          channelType: 'line',
          accountId: 'U_REAL_BOT',
          managerSessionId: 'manager-a',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    appController.gateway.pendingPairingChannels = [
      {
        id: 'line:U_REAL_BOT:U_LINE_USER',
        channelType: 'line',
        accountId: 'U_REAL_BOT',
        sessionType: 'bot_dm',
        code: 'ABCD2345',
        sender: { id: 'U_LINE_USER' },
        target: { id: 'U_LINE_USER' },
        messagePreview: 'hello',
        receivedAt: 1,
      },
    ];

    await act(async () => {
      root.render(<ChannelSetupPanel channelType='line' onClose={() => {}} />);
    });

    const pairingInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Enter the verification code below."]',
    );
    expect(pairingInput).toBeTruthy();
    expect(pairingInput?.value).toBe('ABCD2345');
  });
});

describe('ChannelSetupPanel Feishu QR setup', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    mocks.registerFeishuApp.mockResolvedValue(undefined);
    mocks.gatewayRefresh.mockResolvedValue(undefined);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('does not auto-generate a Feishu QR code before the user confirms the manager', async () => {
    await act(async () => {
      root.render(<ChannelSetupPanel channelType='feishu' onClose={() => {}} />);
    });

    expect(mocks.registerFeishuApp).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Select a Manager, then generate the QR code.');
    expect(getButtonByText(container, 'Manager A').disabled).toBe(false);
    expect(getButtonByText(container, 'Generate QR code')).toBeTruthy();
  });

  it('generates the Feishu QR code for the manager selected by the user', async () => {
    await act(async () => {
      root.render(<ChannelSetupPanel channelType='feishu' onClose={() => {}} />);
    });

    await act(async () => {
      getButtonByText(container, 'Manager A').click();
    });
    await act(async () => {
      getButtonByText(container, 'Manager B').click();
    });
    await act(async () => {
      getButtonByText(container, 'Generate QR code').click();
    });

    expect(mocks.registerFeishuApp).toHaveBeenCalledTimes(1);
    expect(mocks.telemetryLog).not.toHaveBeenCalledWith(
      LogEntry.imChannel,
      expect.objectContaining({
        target: 'connect_submit',
      }),
    );
    expect(mocks.registerFeishuApp).toHaveBeenCalledWith(
      expect.any(String),
      'manager-b',
      'manager-b',
      'Feishu Manager',
      undefined,
    );
  });
});

describe('ChannelSetupPanel Slack setup defaults', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    mocks.approvePairingCode.mockResolvedValue(null);
    mocks.getChannel.mockReturnValue(undefined);
    appController.gateway.bindingsConfig = {
      version: 1,
      conversationBindings: [],
      managerBots: [],
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('uses Slack Manager as the default Slack bot name', async () => {
    await act(async () => {
      root.render(<ChannelSetupPanel channelType='slack' onClose={() => {}} />);
    });

    const botNameInput = Array.from(container.querySelectorAll('input')).find(
      input => input.getAttribute('value') === 'Slack Manager',
    );

    expect(botNameInput).toBeTruthy();
  });

  it('uses the connected Slack bot name in the pairing instructions', async () => {
    appController.gateway.bindingsConfig = {
      version: 1,
      conversationBindings: [],
      managerBots: [
        {
          id: 'bot-slack-manager-a',
          channelType: 'slack',
          accountId: 'manager-a',
          managerSessionId: 'manager-a',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    mocks.getChannel.mockReturnValue({
      type: 'slack',
      displayName: 'Slack',
      status: 'connected',
      running: true,
      updatedAt: '2026-07-03T00:00:00.000Z',
      needsPairing: true,
      botName: 'Acme Helper',
    });

    await act(async () => {
      root.render(<ChannelSetupPanel channelType='slack' onClose={() => {}} />);
    });

    expect(container.textContent).toContain('Open the bot Acme Helperin Slack');
    expect(container.textContent).not.toContain('Open the bot Slack Managerin Slack');
  });

  it('logs IM Channel setup manager selection, copy and cancel actions', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
    const onClose = vi.fn();

    await act(async () => {
      root.render(<ChannelSetupPanel channelType='slack' onClose={onClose} />);
    });

    await act(async () => {
      getButtonByText(container, 'Manager A').click();
    });
    await act(async () => {
      getButtonByText(container, 'Manager B').click();
    });

    expect(mocks.telemetryLog).toHaveBeenCalledWith(
      LogEntry.imChannel,
      expect.objectContaining({
        type: 'click',
        target: 'select_manager',
        ext: expect.objectContaining({
          channel_type: 'slack',
          manager_id: 'manager-b',
          manager_session_id: 'manager-b',
        }),
      }),
    );

    await act(async () => {
      getButtonByText(container, 'copy').click();
    });

    expect(mocks.telemetryLog).toHaveBeenCalledWith(
      LogEntry.imChannel,
      expect.objectContaining({
        type: 'click',
        target: 'copy_link',
        ext: expect.objectContaining({
          channel_type: 'slack',
        }),
      }),
    );

    await act(async () => {
      getButtonByText(container, 'Cancel').click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mocks.telemetryLog).toHaveBeenCalledWith(
      LogEntry.imChannel,
      expect.objectContaining({
        type: 'click',
        target: 'connect_cancel',
        ext: expect.objectContaining({
          channel_type: 'slack',
        }),
      }),
    );
  });

  it('logs Feishu group chat type when cancelling from the pairing phase', async () => {
    appController.gateway.bindingsConfig = {
      version: 1,
      conversationBindings: [],
      managerBots: [
        {
          id: 'bot-feishu-manager-a',
          channelType: 'feishu',
          accountId: 'manager-a',
          managerSessionId: 'manager-a',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    appController.gateway.pendingPairingChannels = [
      {
        id: 'pending-design',
        channelType: 'feishu',
        accountId: 'manager-a',
        sessionType: 'group',
        code: 'ABCD',
        sender: { id: 'U1', displayName: 'Alice' },
        target: { id: 'C-design', displayName: 'Design team' },
        receivedAt: 1,
      },
    ];
    mocks.getChannel.mockReturnValue({
      type: 'feishu',
      displayName: 'Feishu',
      status: 'connected',
      running: true,
      updatedAt: '2026-07-03T00:00:00.000Z',
      needsPairing: true,
      botName: 'Acme Helper',
    });

    await act(async () => {
      root.render(<ChannelSetupPanel channelType='feishu' onClose={() => {}} />);
    });
    mocks.telemetryLog.mockClear();

    await act(async () => {
      getButtonByText(container, 'Back').click();
    });

    expect(mocks.telemetryLog).toHaveBeenCalledWith(
      LogEntry.imChannel,
      expect.objectContaining({
        type: 'click',
        target: 'connect_cancel',
        ext: expect.objectContaining({
          channel_type: 'feishu',
          channel_id: 'C-design',
          channel_name: 'Design team',
          chat_type: 'group',
          manager_id: 'manager-a',
          manager_session_id: 'manager-a',
        }),
      }),
    );
  });

  it('does not remove other managers Slack bindings when the selected binding is missing', async () => {
    appController.gateway.bindingsConfig = {
      version: 1,
      conversationBindings: [],
      managerBots: [
        {
          id: 'bot-slack-manager-b',
          channelType: 'slack',
          accountId: 'manager-b',
          managerSessionId: 'manager-b',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };
    appController.gateway.pendingPairingChannels = [
      {
        id: 'pending-slack-manager-a',
        channelType: 'slack',
        accountId: 'manager-a',
        sessionType: 'bot_dm',
        code: 'ABCD',
        sender: { id: 'U1', displayName: 'Alice' },
        target: { id: 'U1', displayName: 'Alice' },
        receivedAt: 1,
      },
    ];
    mocks.getChannel.mockReturnValue({
      type: 'slack',
      displayName: 'Slack',
      status: 'connected',
      running: true,
      updatedAt: '2026-07-03T00:00:00.000Z',
      needsPairing: true,
      botName: 'Slack Manager',
    });

    await act(async () => {
      root.render(<ChannelSetupPanel channelType='slack' onClose={() => {}} />);
    });

    await act(async () => {
      getButtonByText(container, 'Back').click();
    });

    expect(mocks.removeChannel).not.toHaveBeenCalled();
    expect(appController.gateway.disconnectManagerBot).not.toHaveBeenCalled();
  });
});
