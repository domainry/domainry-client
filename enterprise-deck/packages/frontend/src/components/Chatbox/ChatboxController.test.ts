import { observable, runInAction } from 'mobx';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatboxController } from './ChatboxController';

const mocks = vi.hoisted(() => ({
  appController: {
    config: {},
    isModelRestrictedForCurrentUser: vi.fn(() => false),
    openSettings: vi.fn(),
    user: { isEcoMode: false },
  },
  editorController: null as {
    editor: ReturnType<typeof createEditor>;
    imageAttachmentController: {
      isEmpty: boolean;
      compressionProgress: Map<string, number>;
      hasPendingUploads: boolean;
      getAttachedImages: ReturnType<typeof vi.fn>;
      clearImages: ReturnType<typeof vi.fn>;
      setUploadContext: ReturnType<typeof vi.fn>;
      handleFilesSelected?: ReturnType<typeof vi.fn>;
    };
    getUserMessageContent: ReturnType<typeof vi.fn>;
  } | null,
  isWebMode: vi.fn(),
  detectImageFile: vi.fn(),
  textFileDropInstances: [] as Array<{
    hasPendingUploads: boolean;
    handleFilesSelected: ReturnType<typeof vi.fn>;
    context?: {
      isRemoteProject: () => boolean;
      shouldUseUploadChannel?: () => boolean;
      shouldUseContainerTransport?: () => boolean;
    };
  }>,
  upgradeModalController: {
    show: vi.fn(),
  },
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray | string) =>
    typeof strings === 'string' ? strings : strings[0],
}));

vi.mock('@/components/Toast', () => ({
  toastController: {
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../AppViewModel', () => ({
  appViewModel: {
    confirmLoginWithModal: vi.fn(() => true),
  },
}));

vi.mock('@/models/TopicStore', () => ({
  topicStore: {
    quotedMessage: null,
    clearQuotedMessage: vi.fn(),
  },
}));

vi.mock('@/utils/modeNormalization', () => ({
  normalizeLongRunModeForRuntime: (mode: string) => mode,
}));

vi.mock('../../utils/promptHistory', () => ({
  promptHistory: {
    push: vi.fn(),
  },
}));

vi.mock('../../utils/telemetry/ActionTelemetry', () => ({
  ActionTelemetry: {
    from: vi.fn(() => ({
      withContext: vi.fn(() => ({
        capture: vi.fn(),
      })),
    })),
  },
}));

vi.mock('../../models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('../ModelSelector/UpgradeModal', () => ({
  upgradeModalController: mocks.upgradeModalController,
}));

vi.mock('../../services/MCPCacheService', () => ({
  mcpCacheService: {},
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => vi.fn()),
  },
  ipcService: {
    promptHistory: {
      append: vi.fn(async () => {}),
    },
    slashCommands: {
      loadCustomCommands: vi.fn(async () => ({ commands: [] })),
    },
  },
}));

vi.mock('./debugCreateFileDropData', () => ({
  createDebugFileDropData: vi.fn(),
}));

vi.mock('./imagePreviewMetadata', () => ({
  isImagePreviewMetadata: vi.fn(() => false),
}));

vi.mock('./TextFileDropController', () => ({
  TextFileDropController: class TextFileDropController {
    hasPendingUploads = false;
    handleFilesSelected = vi.fn(async () => undefined);
    context?: {
      isRemoteProject: () => boolean;
      shouldUseUploadChannel?: () => boolean;
      shouldUseContainerTransport?: () => boolean;
    };

    constructor(context?: {
      isRemoteProject: () => boolean;
      shouldUseUploadChannel?: () => boolean;
      shouldUseContainerTransport?: () => boolean;
    }) {
      this.context = context;
      mocks.textFileDropInstances.push(this);
    }
  },
}));

vi.mock('../../services/ServiceBridge', () => ({
  isWebMode: mocks.isWebMode,
}));

vi.mock('../../utils/FileTypeUtils', () => ({
  detectImageFile: mocks.detectImageFile,
}));

vi.mock('../RichTextEditor/EditorController', () => ({
  EditorController: class EditorController {
    editor = mocks.editorController!.editor;
    imageAttachmentController = mocks.editorController!.imageAttachmentController;
    getUserMessageContent = mocks.editorController!.getUserMessageContent;
    setUserMessage = vi.fn();
    destroy = vi.fn();
  },
}));

vi.mock('./utils/placeholderStatus', () => ({
  getDisabledPlaceholder: vi.fn(() => null),
}));

vi.mock('./utils/serializeUserMessageToPlainText', () => ({
  serializeUserMessageToPlainText: vi.fn(() => 'hello'),
}));

vi.mock('./utils/ToolSetMatcher', () => ({
  matchToolSetAtTrigger: vi.fn(() => undefined),
}));

vi.mock('./utils/userMessageCustomCommandContent', () => ({
  addCustomCommandContent: vi.fn(async content => content),
}));

function createEditor() {
  return {
    isEmpty: false,
    isFocused: false,
    commands: {
      blur: vi.fn(),
      clearContent: vi.fn(),
      focus: vi.fn(),
      insertContent: vi.fn(),
    },
    getJSON: vi.fn(() => ({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'hello' }],
        },
      ],
    })),
    getText: vi.fn(() => 'hello'),
    on: vi.fn(),
    state: {
      doc: {
        textContent: 'hello',
        descendants: vi.fn(),
      },
    },
  };
}

function createChatboxData() {
  return {
    agentModel: undefined,
    clearCache: vi.fn(),
    customCommand: undefined,
    designBuildConfig: undefined,
    modelRequestFields: {},
    mode: 'normal',
    planMode: false,
    planModel: '',
    reviewModel: undefined,
    selectedMultiModels: [],
    selectedPlanRules: [],
    selection: { type: 'model' },
    rawSelection: { type: 'model' },
    executionSelection: { type: 'model' },
    thinkLevel: undefined,
    toolsetTrigger: undefined,
  };
}

describe('ChatboxController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isWebMode.mockReturnValue(false);
    mocks.detectImageFile.mockResolvedValue(false);
    mocks.textFileDropInstances.length = 0;
    mocks.appController.user.isEcoMode = false;
    mocks.appController.isModelRestrictedForCurrentUser.mockReturnValue(false);
  });

  it('sends Eco-only multi-model preset metadata when Eco Mode maps the displayed selection', async () => {
    const editor = createEditor();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => [
        { type: 'paragraph', content: [{ type: 'text', text: 'hello' }] },
      ]),
    };
    mocks.appController.user.isEcoMode = true;
    const controller = new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: {
        ...createChatboxData(),
        agentModel: 'kimi-k2-eco',
        planModel: 'kimi-k2-eco,glm-eco',
        selection: { type: 'single', id: 'kimi-k2-eco', thinkLevel: 1 },
        rawSelection: {
          type: 'preset',
          id: 'performance',
          thinkLevel: 1,
          planThinkLevel: 1,
        },
        executionSelection: {
          type: 'preset',
          id: 'performance',
          thinkLevel: 1,
          planThinkLevel: 1,
        },
        thinkLevel: 1,
      } as never,
      cacheKey: 'eco-multi-model-preset',
    });

    await expect(controller.getChatData()).resolves.toEqual(
      expect.objectContaining({
        message: expect.objectContaining({
          agentModel: 'kimi-k2-eco',
          planModel: 'kimi-k2-eco,glm-eco',
          presetId: 'performance',
          multiModelEnabled: true,
        }),
      }),
    );
  });

  it.each([
    ['Free', 'free'],
    ['Eco', 'eco'],
    ['Prime', 'prime'],
  ] as const)(
    'does not forward the retired %s tier when building a direct-model request',
    async (_label, modelTierSelection) => {
      const agentModel = 'byok:local:qwen3.5:9b';
      const editor = createEditor();
      mocks.editorController = {
        editor,
        imageAttachmentController: {
          isEmpty: true,
          compressionProgress: new Map(),
          hasPendingUploads: false,
          getAttachedImages: vi.fn(() => []),
          clearImages: vi.fn(),
          setUploadContext: vi.fn(),
        },
        getUserMessageContent: vi.fn(() => [
          { type: 'paragraph', content: [{ type: 'text', text: 'hello' }] },
        ]),
      };
      const controller = new ChatboxController({
        onSend: vi.fn(async () => true),
        chatboxData: {
          ...createChatboxData(),
          agentModel,
          modelTierSelection,
          planModel: agentModel,
          thinkLevel: 0,
        } as never,
        cacheKey: `tier-${modelTierSelection}`,
      });

      const data = await controller.getChatData();
      expect(data.message.agentModel).toBe(agentModel);
      expect(data.message).not.toHaveProperty('isAutoMode');
      expect(data.message).not.toHaveProperty('isEcoMode');
      expect(data.message).not.toHaveProperty('isFreeMode');
    },
  );

  it('ignores the legacy Manager Eco preference when serializing a direct request', async () => {
    const editor = createEditor();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => [
        { type: 'paragraph', content: [{ type: 'text', text: 'hello' }] },
      ]),
    };
    mocks.appController.user.isEcoMode = true;
    const controller = new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: {
        ...createChatboxData(),
        agentModel: 'legacy-manager-eco',
        mode: 'manager',
        planModel: 'legacy-manager-eco',
        selection: { type: 'single', id: 'legacy-manager-eco', thinkLevel: 1 },
        executionSelection: { type: 'single', id: 'legacy-manager-eco', thinkLevel: 1 },
        thinkLevel: 1,
      } as never,
      cacheKey: 'manager-legacy-eco',
    });

    await expect(controller.getChatData()).resolves.toEqual(
      expect.objectContaining({
        message: expect.objectContaining({
          agentModel: 'legacy-manager-eco',
        }),
      }),
    );
  });

  it('does not forward an old Eco tier restored in Manager mode', async () => {
    const editor = createEditor();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => [
        { type: 'paragraph', content: [{ type: 'text', text: 'hello' }] },
      ]),
    };
    const controller = new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: {
        ...createChatboxData(),
        agentModel: 'auto:balance',
        mode: 'manager',
        modelTierSelection: 'eco',
        planModel: 'auto:balance',
      } as never,
      cacheKey: 'manager-eco-tier',
    });

    const data = await controller.getChatData();

    expect(data.message).toEqual(
      expect.objectContaining({
        agentModel: 'auto:balance',
      }),
    );
  });

  it('opens the upgrade modal instead of sending an existing restricted selection', async () => {
    const editor = createEditor();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: false,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => [
        { type: 'paragraph', content: [{ type: 'text', text: 'hello' }] },
      ]),
    };
    const onSend = vi.fn(async () => true);
    const chatboxData = {
      ...createChatboxData(),
      agentModel: 'claude-opus-4-8',
    };
    mocks.appController.isModelRestrictedForCurrentUser.mockImplementation(
      modelKey => modelKey === 'claude-opus-4-8',
    );
    const controller = new ChatboxController({
      onSend,
      chatboxData: chatboxData as never,
      cacheKey: 'restricted-model',
    });

    await controller.send('button');

    expect(mocks.upgradeModalController.show).toHaveBeenCalledWith('claude-opus-4-8');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('runs onBeforeSend before clearing editor content', async () => {
    const editor = createEditor();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: false,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'hello' }],
        },
      ]),
    };
    const onSend = vi.fn(async () => true);
    const onBeforeSend = vi.fn(() => 'blocked' as const);
    const controller = new ChatboxController({
      onSend,
      onBeforeSend,
      chatboxData: createChatboxData() as never,
      cacheKey: 'test',
    });
    editor.commands.clearContent.mockClear();

    await controller.send('button');

    expect(onBeforeSend).toHaveBeenCalledOnce();
    expect(onSend).not.toHaveBeenCalled();
    expect(editor.commands.clearContent).not.toHaveBeenCalled();
  });

  it('does not clear editor content when draft is empty and a reaction re-runs', () => {
    const editor = createEditor();
    // Editor currently holds user-typed text.
    editor.isEmpty = false;
    const imageAttachmentController = observable(
      {
        isEmpty: true,
        compressionProgress: new Map<string, number>(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      { isEmpty: observable },
    );
    mocks.editorController = {
      editor,
      imageAttachmentController,
      getUserMessageContent: vi.fn(() => []),
    };

    // Empty draft, but observable so the auto-sync reaction is live.
    const chatboxData = observable(
      { ...createChatboxData(), draftContent: [] as unknown[] },
      { draftContent: observable.ref },
    );

    new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: chatboxData as never,
      cacheKey: 'race',
    });
    editor.commands.clearContent.mockClear();

    // Simulate a pasted image mutating an unrelated observable, which used to
    // re-run the draft auto-sync reaction and wipe the in-progress text.
    runInAction(() => {
      imageAttachmentController.isEmpty = false;
    });

    expect(editor.commands.clearContent).not.toHaveBeenCalled();
  });

  it('restores a non-empty draft into an empty editor without clearing it', () => {
    const editor = createEditor();
    editor.isEmpty = true;
    // Empty editor text so `contentEmpty` is true and restore uses setUserMessage.
    editor.getText = vi.fn(() => '');
    const setUserMessage = vi.fn();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => []),
    };

    const draft = [{ type: 'paragraph', content: [{ type: 'text', text: 'draft' }] }];
    const chatboxData = observable(
      { ...createChatboxData(), draftContent: draft as unknown[] },
      { draftContent: observable.ref },
    );

    const controller = new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: chatboxData as never,
      cacheKey: 'restore',
    });
    // Bridge the mocked EditorController.setUserMessage so we can assert restore.
    controller.editorController.setUserMessage = setUserMessage;

    runInAction(() => {
      chatboxData.draftContent = [...draft];
    });

    // Empty editor + non-empty draft => seed via setUserMessage, never clear.
    expect(setUserMessage).toHaveBeenCalled();
    expect(editor.commands.clearContent).not.toHaveBeenCalled();
  });

  it('does not append a draft that already matches the editor content', () => {
    const draft = [{ type: 'paragraph', content: [{ type: 'text', text: 'draft' }] }];
    const editor = createEditor();
    editor.isEmpty = false;
    editor.getText = vi.fn(() => 'draft');
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => draft),
    };

    new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: observable(
        { ...createChatboxData(), draftContent: draft as unknown[] },
        { draftContent: observable.ref },
      ) as never,
      cacheKey: 'matching-draft',
    });

    expect(editor.commands.insertContent).not.toHaveBeenCalled();
  });

  it('clears residual whitespace after the last visible editor node is deleted', () => {
    const editor = createEditor();
    editor.getText.mockReturnValue('Create Image ');
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => []),
    };

    new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: createChatboxData() as never,
      cacheKey: 'placeholder-after-delete',
    });
    editor.commands.clearContent.mockClear();

    const updateListener = editor.on.mock.calls.find(([event]) => event === 'update')?.[1];
    editor.getText.mockReturnValue(' ');
    editor.isEmpty = false;
    updateListener?.();

    expect(editor.commands.clearContent).toHaveBeenCalledOnce();
  });

  it('does not clear a display label that replaces existing text', () => {
    const editor = createEditor();
    editor.getText.mockReturnValue('Existing draft');
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => []),
    };

    new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: createChatboxData() as never,
      cacheKey: 'display-label-replacement',
    });
    editor.commands.clearContent.mockClear();

    const updateListener = editor.on.mock.calls.find(([event]) => event === 'update')?.[1];
    editor.getText.mockReturnValue(' ');
    editor.isEmpty = false;
    editor.state.doc.descendants.mockImplementation(callback => {
      callback({ type: { name: 'displayLabel' } });
    });
    updateListener?.();

    expect(editor.commands.clearContent).not.toHaveBeenCalled();
  });

  it('routes mention Skills settings through the owning conversation action', () => {
    const editor = createEditor();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => []),
    };
    const controller = new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: createChatboxData() as never,
      cacheKey: 'mention-skills-settings',
    });
    const openManagerSkills = vi.fn();
    controller.openSkillsSettingsAction = openManagerSkills;

    controller.mentionContext.onOpenSkillsSettings?.();

    expect(openManagerSkills).toHaveBeenCalledOnce();
    expect(mocks.appController.openSettings).not.toHaveBeenCalled();
  });

  it('keeps the Project mention Skills settings fallback', () => {
    const editor = createEditor();
    mocks.editorController = {
      editor,
      imageAttachmentController: {
        isEmpty: true,
        compressionProgress: new Map(),
        hasPendingUploads: false,
        getAttachedImages: vi.fn(() => []),
        clearImages: vi.fn(),
        setUploadContext: vi.fn(),
      },
      getUserMessageContent: vi.fn(() => []),
    };
    const controller = new ChatboxController({
      onSend: vi.fn(async () => true),
      chatboxData: createChatboxData() as never,
      cacheKey: 'mention-skills-settings-project',
    });

    controller.mentionContext.onOpenSkillsSettings?.();

    expect(mocks.appController.openSettings).toHaveBeenCalledWith('skill');
  });
});

function invokePickFiles(controller: ChatboxController): void {
  const pickFiles = Object.getPrototypeOf(controller).pickFiles as (this: ChatboxController) => void;
  pickFiles.call(controller);
}
