import { workspaceContainerRegistry } from '../../services/WorkspaceContainerRegistry';
// src/Tiptap.tsx
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  ChatboxComposerFrame,
  type ChatboxSendData,
  type ChatboxSendSource,
  useChatboxControllerLifecycle,
  useChatboxResizeState,
} from '@verdent/app-shared-ui/chatbox';
import { EditPlanWindowIcon } from '@verdent/design/icons';
import { cn, Message, Switch, Tooltip } from '@verdent/design/v2';
import type { FileItem, UserMessageBody } from '@verdent/shared';
import { autorun } from 'mobx';
import { observer } from 'mobx-react-lite';
import {
  type ForwardedRef,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { LAYOUT_WIDTHS } from '../../constants/layout';
import { useProductCapabilities } from '../../contexts/ProductCapabilitiesContext';
import { appController } from '../../models/AppController';
import type { ManagerPluginsModel } from '../../models/ManagerPluginsModel';
import type { ProjectModel } from '../../models/ProjectModel';
import { projectSourceCapabilities } from '../../models/projectSource';
import type { SessionModel } from '../../models/SessionModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import { type EditorGroup, FileEditorInput } from '../../services/editor';

import { isExternalAgentModelKey } from '../../utils/externalAgentModel';
import { hasImageContent } from '../../utils/FileTypeUtils';
import { isByokModelKey } from '../../utils/imageModelCompatibility';
import { useMemoizedFn } from '../../utils/useMemoizedFn';
import { useEffectOwnedResource } from '../../hooks/useEffectOwnedResource';
import { useWorkspaceEditorOptional } from '../FileEditor/workspace/WorkspaceEditorProvider';
import { ManagerSessionFixedModelBadge } from '../HomePage/ManagerSessionFixedModelBadge';
import type { ModelOption } from '../ModelSelector';

import { RichTextEditor } from '../RichTextEditor/RichTextEditor';
import { toastController } from '../Toast';
import './chatbox.css';
import { ChatboxController } from './ChatboxController';
import type { ChatboxData } from './ChatboxData';
import { logInputboxClick } from './logChatbox';
import { QuotedMessageBar } from './QuotedMessageBar';
import { CliModelPicker, CliPermissions } from './Toolbar/CliOptions';
import { MentionButton } from './Toolbar';
import { AgentModelSelector } from './Toolbar/AgentModelSelector';
import { PluginsButton } from './Toolbar/PluginsButton';

import { SendButton } from './Toolbar/SendButton';
import { SkillsButton } from './Toolbar/SkillsButton';
import { ThinkSwitcher } from './Toolbar/ThinkSwitcher';
import { usePlanModeShortcut } from './usePlanModeShortcut';

/** Chatbox 组件的 props 类型定义 */
export interface ChatboxProps {
  /** 当前项目（受控） */
  project?: ProjectModel;
  /** 当前工作区（受控） */
  workspace?: WorkspaceModel;
  /** 发送消息时的回调函数 */
  onSend: (data: ChatboxSendData, source: ChatboxSendSource) => Promise<boolean>;
  onBeforeSend?: (
    data: ChatboxSendData,
    source: ChatboxSendSource,
  ) => Promise<'continue' | 'blocked'> | 'continue' | 'blocked';
  /** 当前 controller 发生变化时通知父组件。 */
  onControllerChange?: (controller: ChatboxController | null) => void;
  /**
   * 同步把"刚发出的消息"加入目标 session 的 pending outbox。
   * 返回的 nonce 会随 {@link ChatboxSendData.nonce} 回到 onSend，调用方将它
   * 透传给 `SessionModel.sendMessage`，避免真实发送路径再次 enqueue。
   * 未提供时走兼容分支（enqueue 发生在 sendMessage 内部）。
   */
  enqueueOptimistic?: (message: UserMessageBody, timestamp: number) => string | undefined;
  /** 按钮类型：发送 或 停止 */
  btnType: 'send' | 'stop' | 'loading';
  /** 停止按钮的回调（可选） */
  onStop?: () => void;
  /** Owner-provided, externally stable identity for this composer. */
  testIdPrefix: string;
  cacheKey: string;
  /** 是否在首页（显示智能提示） */
  isHomePage?: boolean;
  chatboxData: ChatboxData;
  showMultiModelToggle?: boolean;
  /** 队列是否正在编辑中 */
  isQueueEditing?: boolean;
  /** 取消队列编辑的回调 */
  onCancelQueueEdit?: () => void;
  /** Manager 模式：隐藏工具栏按钮和模式选择器 */
  managerMode?: boolean;
  /** Manager session owned by this composer. */
  managerSessionId?: string;
  /** Override the Skills button action for the owning conversation surface. */
  onSkillsClick?: () => void;
  pluginsModel?: ManagerPluginsModel;
  pluginsPlacement?: 'top' | 'bottom';
  /** Allow plugin reads when the owning runtime is available. */
  pluginsRefreshEnabled?: boolean;
  /** Request the owning runtime after an explicit plugin-picker interaction. */
  onPluginsRefreshRequest?: () => void;
  /** Host-owned context shown while plugin reads wait for the runtime. */
  pluginsLoadingMessage?: React.ReactNode;
  isMultiModelChild?: boolean;
  /** 消息队列中的消息数量 */
  queueCount?: number;
  /** Lock mode selector for existing LongRun / orchestrated sessions */
  modeLocked?: boolean;
  /** Enable the Desktop project composer shortcut for toggling Plan mode. */
  enablePlanModeShortcut?: boolean;
  /** 使用 Reply 面板的引用状态（而非主会话的 quotedMessage） */
  useReplyPanelQuote?: boolean;
  /** Optional state snapshot captured by the composer owner at send time. */
  getSendSnapshot?: () => ChatboxSendData['sendSnapshot'];
  /** 工具栏右侧额外内容（在发送按钮左边）。传入函数可感知紧凑模式 */
  toolbarTrailing?: React.ReactNode | ((opts: { isCompact: boolean }) => React.ReactNode);
  /** 输入编辑器上方额外内容 */
  editorTopContent?: React.ReactNode;
  placeholder?: string | (() => string);
  sendDisabled?: boolean;
  sendDisabledTooltip?: string;
  compactLayout?: boolean;
  /** Hide mention pages that the host runtime cannot serve. */
  runtimeMentionPagesDisabled?: boolean;
  /** Allow direct local-directory drops when the host can resolve local paths. */
  localDirectoryDropEnabled?: boolean;
  /** 进入紧凑模式的宽度阈值，默认 LAYOUT_WIDTHS.CHATBOX_COMPACT_THRESHOLD */
  compactWidthThreshold?: number;
  /** Visual treatment for the composer surface. Landing uses the taller empty-state layout. */
  appearance?: 'default' | 'landing';
  classNames?: {
    root?: string;
    wrapper?: string;
    editorArea?: string;
    bottomBar?: string;
    leftSide?: string;
    rightSide?: string;
  };
  telemetryContext?: {
    from?: string;
    page?: string;
  };
  telemetrySession?: SessionModel;
}

const TOOLBAR_COLLISION_SAFETY_GAP = 4;
const MIN_MODEL_PRIMARY_LABEL_WIDTH = 24;

type ToolbarModelDensity = 'full' | 'primary' | 'icon';

interface ToolbarLayoutDensity {
  leftCompact: boolean;
  model: ToolbarModelDensity;
}

function measureAdaptiveLeftWidth(
  element: HTMLElement,
  density: 'full' | 'compact',
): number {
  const style = window.getComputedStyle(element);
  const children = Array.from(element.children);
  const childrenWidth = children.reduce((width, child) => {
    const control = child.matches('[data-toolbar-left-adaptive-control]')
      ? child
      : child.querySelector('[data-toolbar-left-adaptive-control]');
    const probe = control?.querySelector(
      `[data-toolbar-left-width-probe="${density}"]`,
    ) as HTMLElement | null;
    const childWidth = probe
      ? probe.getBoundingClientRect().width
      : Math.max(child.getBoundingClientRect().width, (child as HTMLElement).scrollWidth);
    return width + childWidth;
  }, 0);
  const targetGap = density === 'compact' ? 4 : 8;
  const targetPaddingRight = density === 'compact' ? 8 : 20;
  return (
    childrenWidth +
    targetGap * Math.max(0, children.length - 1) +
    Number.parseFloat(style.paddingLeft) +
    targetPaddingRight
  );
}

function parseCssPixel(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function measureFlexWidthExcluding(
  element: HTMLElement,
  excludedElement: HTMLElement,
): number {
  const style = window.getComputedStyle(element);
  const children = Array.from(element.children) as HTMLElement[];
  const childrenWidth = children.reduce((width, child) => {
    if (child === excludedElement) return width;
    if (child.contains(excludedElement)) {
      return width + measureFlexWidthExcluding(child, excludedElement);
    }
    return width + child.getBoundingClientRect().width;
  }, 0);

  return (
    childrenWidth +
    parseCssPixel(style.columnGap || style.gap) * Math.max(0, children.length - 1) +
    parseCssPixel(style.paddingLeft) +
    parseCssPixel(style.paddingRight)
  );
}

function startToolbarLayoutObserver(
  wrapper: HTMLDivElement,
  getCurrentDensity: () => ToolbarLayoutDensity,
  onDensityChange: (density: ToolbarLayoutDensity) => void,
): (() => void) | undefined {
  const leftSide = wrapper.querySelector<HTMLElement>('.left-side');
  const rightSide = wrapper.querySelector<HTMLElement>('.right-side');
  const modelTrigger = wrapper.querySelector<HTMLElement>('[data-model-selector-trigger]');
  const modelSlot = wrapper.querySelector<HTMLElement>('[data-toolbar-model-slot]');
  const fullProbe = wrapper.querySelector<HTMLElement>(
    '[data-model-selector-width-probe="full"]',
  );
  const fullReserveProbe = wrapper.querySelector<HTMLElement>(
    '[data-model-selector-width-probe="full-reserve"]',
  );
  const primaryProbe = wrapper.querySelector<HTMLElement>(
    '[data-model-selector-width-probe="primary"]',
  );
  const primaryLabelProbe = wrapper.querySelector<HTMLElement>(
    '[data-model-selector-primary-label-probe]',
  );
  const bottomBar = leftSide?.parentElement;
  if (
    !leftSide ||
    !rightSide ||
    !modelTrigger ||
    !modelSlot ||
    !fullProbe ||
    !fullReserveProbe ||
    !primaryProbe ||
    !primaryLabelProbe ||
    !bottomBar
  ) {
    return;
  }

  const update = () => {
    const bottomBarStyle = window.getComputedStyle(bottomBar);
    const availableWidth =
      bottomBar.clientWidth -
      Number.parseFloat(bottomBarStyle.paddingLeft) -
      Number.parseFloat(bottomBarStyle.paddingRight);
    const rightSideWithoutModel = measureFlexWidthExcluding(rightSide, modelSlot);
    const fullLeftWidth = measureAdaptiveLeftWidth(leftSide, 'full');
    const compactLeftWidth = measureAdaptiveLeftWidth(leftSide, 'compact');
    const fullModelWidth = Math.max(
      fullProbe.getBoundingClientRect().width,
      fullReserveProbe.getBoundingClientRect().width,
    );
    const fits = (leftWidth: number, modelWidth: number) =>
      leftWidth + rightSideWithoutModel + modelWidth + TOOLBAR_COLLISION_SAFETY_GAP <=
      availableWidth;
    const leftCompact = !fits(fullLeftWidth, fullModelWidth);
    const resolvedLeftWidth = leftCompact ? compactLeftWidth : fullLeftWidth;
    const primaryLabelWidth =
      availableWidth -
      resolvedLeftWidth -
      rightSideWithoutModel -
      (primaryProbe.getBoundingClientRect().width -
        primaryLabelProbe.getBoundingClientRect().width) -
      TOOLBAR_COLLISION_SAFETY_GAP;
    modelTrigger.style.setProperty(
      '--model-selector-primary-max-width',
      `${Math.max(0, primaryLabelWidth)}px`,
    );
    const model: ToolbarModelDensity = fits(resolvedLeftWidth, fullModelWidth)
      ? 'full'
      : primaryLabelWidth >= MIN_MODEL_PRIMARY_LABEL_WIDTH
        ? 'primary'
        : 'icon';
    const nextDensity: ToolbarLayoutDensity = { leftCompact, model };
    const currentDensity = getCurrentDensity();

    if (
      nextDensity.leftCompact === currentDensity.leftCompact &&
      nextDensity.model === currentDensity.model
    ) {
      return;
    }

    onDensityChange(nextDensity);
  };

  update();
  const resizeObserver = new ResizeObserver(update);
  resizeObserver.observe(bottomBar);
  resizeObserver.observe(leftSide);
  resizeObserver.observe(rightSide);
  const adaptiveElements = Array.from(
    leftSide.querySelectorAll(
      '[data-toolbar-left-adaptive-control], [data-toolbar-left-width-probe]',
    ),
  ) as HTMLElement[];
  for (const adaptiveElement of adaptiveElements) {
    resizeObserver.observe(adaptiveElement);
  }
  return () => resizeObserver.disconnect();
}

function useToolbarLayoutDensity(
  wrapperRef: React.RefObject<HTMLDivElement | null>,
): ToolbarLayoutDensity {
  const [density, setDensity] = useState<ToolbarLayoutDensity>({
    leftCompact: false,
    model: 'full',
  });
  const densityRef = useRef(density);

  densityRef.current = density;

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    return startToolbarLayoutObserver(
      wrapper,
      () => densityRef.current,
      nextDensity => {
        densityRef.current = nextDensity;
        setDensity(nextDensity);
      },
    );
  }, [wrapperRef]);

  return density;
}

interface ChatboxContentProps extends ChatboxProps {
  controller: ChatboxController;
  forwardedRef: ForwardedRef<ChatboxController>;
  getTelemetryContext: NonNullable<ChatboxController['getTelemetryContext']>;
}

const ChatboxContent = observer(
  ({
        project,
        workspace,
        onControllerChange,
        btnType,
        onStop,
        testIdPrefix,
        cacheKey,
        chatboxData,
        isHomePage = false,
        showMultiModelToggle = false,
        isQueueEditing = false,
        onCancelQueueEdit,
        managerMode = false,
        managerSessionId,
        onSkillsClick,
        pluginsModel,
        pluginsPlacement = 'top',
        pluginsRefreshEnabled = true,
        onPluginsRefreshRequest,
        pluginsLoadingMessage,
        isMultiModelChild = false,
        modeLocked = false,
        enablePlanModeShortcut = false,
        toolbarTrailing,
        editorTopContent,
        sendDisabled = false,
        sendDisabledTooltip,
        compactLayout = false,
        runtimeMentionPagesDisabled,
        localDirectoryDropEnabled,
        compactWidthThreshold = LAYOUT_WIDTHS.CHATBOX_COMPACT_THRESHOLD,
        appearance = 'default',
        classNames,
        useReplyPanelQuote = false,
        getSendSnapshot,
        controller,
        forwardedRef,
        getTelemetryContext,
      }: ChatboxContentProps) => {
      useLingui();
      const { hostedIntegrationService } = useProductCapabilities();
      const chatboxWrapperRef = useRef<HTMLDivElement>(null);
      const composerTestId = testIdPrefix;
      const isCompact = useChatboxResizeState(chatboxWrapperRef, compactWidthThreshold);
      const toolbarDensity = useToolbarLayoutDensity(chatboxWrapperRef);

      useChatboxControllerLifecycle({
        controller,
        chatboxData,
        getSendSnapshot,
        modeLocked,
        managerMode,
        sendDisabled,
      });

      useImperativeHandle(forwardedRef, () => controller, [controller]);

      useEffect(() => {
        onControllerChange?.(controller);
        return () => onControllerChange?.(null);
      }, [controller, onControllerChange]);

      useEffect(() => {
        controller.getTelemetryContext = getTelemetryContext;
      }, [controller, getTelemetryContext]);

      useEffect(() => {
        controller.openSkillsSettingsAction = onSkillsClick;
      }, [controller, onSkillsClick]);

      useEffect(() => {
        controller.setManagerSessionId(managerMode ? managerSessionId : undefined);
      }, [controller, managerMode, managerSessionId]);

      useEffect(() => {
        if (!managerMode) {
          return;
        }

        const dispose = autorun(() => {
          appController.managerSession.setComposerHasText(controller.contentText.trim().length > 0);
        });

        return () => {
          appController.managerSession.setComposerHasText(false);
          dispose();
        };
      }, [controller, managerMode]);

      // Keep project-scoped commands and transports aligned with the visible composer.
      useEffect(() => autorun(() => {
        controller.setProjectId(project?.id);
        controller.setProjectPath(project?.path ?? '');
        controller.setProjectName(project?.name ?? '');
        controller.setProjectSource(project?.sourceKind ?? 'local');
        controller.setProjectTransport(project?.transport);
        controller.setProjectEventSource(project?.eventSource);
        controller.setWorkingDir(workspace?.path ?? project?.path ?? '');
      }), [controller, workspace, project]);

      // 绑定最近文件回调：按 MRU 顺序从编辑器 tabs 中提取最近打开的文件
      const workspaceEditor = useWorkspaceEditorOptional();
      const getRecentFiles = useMemoizedFn((): FileItem[] => {
        // 优先使用 chatbox 所属 workspace 的 EditorGroup，避免在 Workbench 顶层
        // 常驻的 manager-standalone provider 下错误命中 standalone group。
        let group: EditorGroup | undefined;
        const targetWorkspace = workspace ?? appController.activeProject?.activeWorkspace;
        if (targetWorkspace) {
          const services = workspaceContainerRegistry.get(targetWorkspace.key);
          group = services?.editorService.getGroup('default');
        }
        if (!group) {
          group = workspaceEditor?.defaultGroup;
        }
        if (!group) return [];

        const tabsByResource = new Map<string, FileEditorInput>();
        for (const tab of group.tabs) {
          const input = tab.input;
          if (input instanceof FileEditorInput && !input.gitRef) {
            tabsByResource.set(input.resource, input);
          }
        }

        const files: FileItem[] = [];
        for (const resource of group.mruResources) {
          if (files.length >= 3) break;
          const input = tabsByResource.get(resource);
          if (!input) continue;
          const filename = input.getName();
          files.push({
            key: input.filePath,
            title: filename,
            filename,
            filepath: input.filePath,
            isDirectory: false,
          });
        }
        return files;
      });
      useEffect(() => {
        controller.recentFilesFn = getRecentFiles;
        return () => {
          controller.recentFilesFn = null;
        };
      }, [controller, getRecentFiles]);

      const getTerminals = useMemoizedFn(() => {
        const group = workspace?.terminalGroup;
        if (!group) return [];
        return group.terminals.map((terminal, index) => ({
          id: terminal.id,
          name: group.getDisplayName(terminal, index),
          type: terminal.type,
        }));
      });
      useEffect(() => {
        controller.terminalsFn = getTerminals;
        return () => {
          controller.terminalsFn = null;
        };
      }, [controller, getTerminals]);

      const externalAgentRestricted = isExternalAgentModelKey(controller.chatboxData.agentModel);
      const externalAgentsEnabled = project?.capabilities.externalAgents ?? projectSourceCapabilities('local').externalAgents;
      const handleBeforeModelSelect = useMemoizedFn((option: ModelOption) => {
        const isByokOption =
          option.type === 'single' &&
          (option.isCustom === true ||
            option.teamApiKeySource !== undefined ||
            isByokModelKey(option.modelKey));
        if (isByokOption && !option.supportsImages) {
          const hasPendingImages =
            controller.imageAttachmentController.attachedImages.length > 0;
          if (hasPendingImages) {
            toastController.error({
              title: t`Cannot switch to this model`,
              description: t`Remove attached images before switching to a model that does not support Vision input.`,
            });
            return false;
          }
          const editorContent = controller.editorController.getUserMessageContent();
          if (hasImageContent(editorContent)) {
            toastController.error({
              title: t`Cannot switch to this model`,
              description: t`Remove image file references before switching to a model that does not support Vision input.`,
            });
            return false;
          }
        }
        return true;
      });
      const resolvedSendDisabledTooltip = sendDisabledTooltip ?? t`Sending is temporarily unavailable`;
      const planModeShortcut = usePlanModeShortcut({
        controller,
        enabled: enablePlanModeShortcut,
        externalAgentRestricted,
        isMultiModelChild,
        managerMode,
        modeLocked,
      });
      const isRunningFollowUp = btnType === 'stop' && !sendDisabled && controller.sendable;
      const primaryButtonType =
        btnType === 'loading' ? 'loading' : isQueueEditing || isRunningFollowUp ? 'send' : btnType;
      const showBlockedSend = useMemoizedFn(() => {
        Message.info(resolvedSendDisabledTooltip, 1600);
      });
      const handleKeyDownCapture = useMemoizedFn(
        (event: React.KeyboardEvent<HTMLDivElement>) => {
          if (!sendDisabled) return;
          if (
            event.key !== 'Enter' ||
            event.shiftKey ||
            event.metaKey ||
            event.ctrlKey ||
            event.altKey ||
            event.nativeEvent.isComposing
          ) {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          showBlockedSend();
        },
      );

      return (
        <ChatboxComposerFrame
            testId={composerTestId}
            queueEditingTestId={`${composerTestId}-queue-editing`}
            attachmentUploadController={controller.textFileDropController}
            rootClassName={classNames?.root}
            wrapperRef={chatboxWrapperRef}
            wrapperClassName={cn(appearance === 'landing' && 'chatbox-landing', classNames?.wrapper)}
            editorAreaClassName={classNames?.editorArea}
            bottomBarClassName={classNames?.bottomBar}
            leftSideClassName={cn(
              toolbarDensity.leftCompact && 'gap-1 pr-2',
              classNames?.leftSide,
            )}
            rightSideClassName={classNames?.rightSide}
            isDragging={controller.isDragging}
            isQueueEditing={isQueueEditing}
            compactLayout={compactLayout}
            onDropCapture={controller.handleDropCapture}
            onDragOver={controller.handleDragOver}
            onDragEnter={controller.handleDragEnter}
            onDragLeave={controller.handleDragLeave}
            onKeyDownCapture={handleKeyDownCapture}
            queueEditingContent={
              <>
                <EditPlanWindowIcon className='w-3 h-3 text-black-clear-85-v2' />
                <span className='flex-1 text-[12px] leading-[18px] text-black-clear-85-v2'>
                  {t`Editing queued message`}
                </span>
                <button
                  type='button'
                  onClick={onCancelQueueEdit}
                  className='text-[12px] leading-[18px] text-black-clear-45-v2 hover:text-black-clear-65-v2 transition-colors'
                >
                  {t`Cancel`}
                </button>
              </>
            }
            editorTopContent={editorTopContent}
            quoteContent={managerMode && <QuotedMessageBar useReplyPanel={useReplyPanelQuote} />}
            editor={
              <RichTextEditor
                controller={controller.editorController}
                testId={`${composerTestId}-input`}
                onFocus={planModeShortcut.onFocus}
                onBlur={planModeShortcut.onBlur}
              />
            }
            leftControls={
              <>
                  <MentionButton controller={controller} tooltipPlacement={'top'} />
                  {externalAgentRestricted && <CliPermissions data={controller.chatboxData} />}
                  {!externalAgentRestricted && (
                    <SkillsButton
                      controller={controller}
                      isCompact={toolbarDensity.leftCompact}
                      testIdPrefix={composerTestId}
                      tooltipPlacement={'top'}
                      getTelemetryContext={getTelemetryContext}
                      onClick={onSkillsClick}
                    />
                  )}
                  {!externalAgentRestricted && hostedIntegrationService && (
                    <PluginsButton
                      controller={controller}
                      isCompact={toolbarDensity.leftCompact}
                      testIdPrefix={composerTestId}
                      tooltipPlacement={pluginsPlacement}
                      pluginsModel={pluginsModel}
                      refreshEnabled={pluginsRefreshEnabled}
                      onRefreshRequest={onPluginsRefreshRequest}
                      loadingMessage={pluginsLoadingMessage}
                    />
                  )}

              </>
            }
            rightControls={
              <>
                  {typeof toolbarTrailing === 'function'
                    ? toolbarTrailing({ isCompact })
                    : toolbarTrailing}
                  {managerMode ? (
                    <div className='flex shrink-0 items-center gap-[8px]'>
                      <ManagerSessionFixedModelBadge
                        chatboxData={controller.chatboxData}
                        getTelemetryContext={getTelemetryContext}
                      />
                      <ThinkSwitcher
                        chatboxData={controller.chatboxData}
                        getTelemetryContext={getTelemetryContext}
                        isCompact={isCompact}
                      />
                    </div>
                  ) : (
                    !isMultiModelChild && (
                      <div className='flex shrink-0 items-center gap-[8px]'>
                        <div
                          data-toolbar-model-slot
                          className='flex shrink-0 items-center justify-end gap-[8px]'
                        >
                          <div
                            data-model-selector-variant='comparison'
                            data-model-selector-compact={toolbarDensity.model === 'icon'}
                            data-model-selector-density={toolbarDensity.model}
                            data-onboarding-id='project-model-selector'
                          >
                            <AgentModelSelector
                              chatboxData={controller.chatboxData}

                              dropdownAppearance='single-card'
                              enableShortcut
                              isCompact={!externalAgentRestricted && toolbarDensity.model === 'icon'}
                              isPrimaryOnly={externalAgentRestricted || toolbarDensity.model === 'primary'}
                              onBeforeSelect={handleBeforeModelSelect}

                              showMultiModelToggle={showMultiModelToggle}
                              useStableTriggerWidth={false}
                              externalAgentsEnabled={externalAgentsEnabled}
                              page={isHomePage ? 'deck_home' : 'chat'}
                              getTelemetryContext={getTelemetryContext}
                            />
                          </div>
                        </div>
                        {externalAgentRestricted ? (
                          <CliModelPicker key={controller.chatboxData.agentModel} data={controller.chatboxData} />
                        ) : <ThinkSwitcher
                          chatboxData={controller.chatboxData}
                          getTelemetryContext={getTelemetryContext}
                          isCompact={isCompact}
                        />}
                        {!externalAgentRestricted && (
                          <>
                            <div className='h-[13.5px] w-px shrink-0 bg-black-clear-15-v2' />
                            <Tooltip content={t`Create plan before building`} placement='top'>
                              <div
                                className={cn(
                                  'flex h-[20px] shrink-0 items-center gap-1 px-1 select-none',
                                  modeLocked ? 'cursor-not-allowed' : 'cursor-pointer',
                                )}
                              >
                                <Switch
                                  size='xs'
                                  isSelected={controller.chatboxData.planMode}
                                  isDisabled={modeLocked}
                                  onValueChange={value => {
                                    controller.chatboxData.setUserConfiged();
                                    controller.chatboxData.setPlanMode(value);
                                  }}
                                  aria-label={t`Plan`}
                                />
                                <span
                                  className='cursor-inherit select-none text-[13px] leading-[20px] text-black-clear-65-v2'
                                  onClick={() => {
                                    if (modeLocked) return;
                                    controller.chatboxData.setUserConfiged();
                                    controller.chatboxData.setPlanMode(
                                      !controller.chatboxData.planMode,
                                    );
                                  }}
                                >
                                  {t`Plan`}
                                </span>
                              </div>
                            </Tooltip>
                          </>
                        )}
                      </div>
                    )
                  )}
                  <SendButton
                    onClick={() => {
                      if (primaryButtonType === 'send') {
                        controller.send(
                          isQueueEditing || isRunningFollowUp ? 'queue' : 'button',
                        );
                        return;
                      }
                      if (primaryButtonType === 'stop') {
                        onStop?.();
                        logInputboxClick('inputbox_stop', getTelemetryContext());
                      }
                    }}
                    disabled={
                      primaryButtonType === 'loading' ||
                      (primaryButtonType === 'send' && (!controller.sendable || sendDisabled))
                    }
                    type={primaryButtonType}
                    testId={`${composerTestId}-${primaryButtonType === 'stop' ? 'stop' : 'send'}`}
                    tooltip={
                      primaryButtonType === 'send' && sendDisabled
                        ? resolvedSendDisabledTooltip
                        : primaryButtonType === 'send' && controller.isTextTooLong
                          ? t`Message too long`
                          : undefined
                    }
                  />
              </>
            }
            afterFrame={
              <>


              </>
            }
          />
      );
    },
);

export const Chatbox = observer(
  forwardRef<ChatboxController, ChatboxProps>((props, ref) => {
    const {
      project,
      workspace,
      onSend,
      onBeforeSend,
      enqueueOptimistic,
      cacheKey,
      chatboxData,
      placeholder,
      getSendSnapshot,
      telemetryContext,
      telemetrySession,
    } = props;
    const handleSend = useMemoizedFn(async (data: ChatboxSendData, source: ChatboxSendSource) => {

      return await onSend(data, source);
    });
    const handleBeforeSend = useMemoizedFn(
      async (data: ChatboxSendData, source: ChatboxSendSource) => {
        return (await onBeforeSend?.(data, source)) ?? ('continue' as const);
      },
    );
    const enqueueOptimisticRef = useRef(enqueueOptimistic);
    enqueueOptimisticRef.current = enqueueOptimistic;
    const handleEnqueueOptimistic = useMemoizedFn(
      (message: UserMessageBody, timestamp: number): string | undefined =>
        enqueueOptimisticRef.current?.(message, timestamp),
    );
    const placeholderRef = useRef(placeholder);
    placeholderRef.current = placeholder;
    const getTelemetryContext = useMemoizedFn(() => {
      const sessionContext = telemetrySession?.getCurrentTelemetryContext();
      return {
        from: telemetryContext?.from ?? sessionContext?.from,
        page: telemetryContext?.page ?? sessionContext?.page,
        session: telemetrySession,
        project,
        workspace,
      };
    });
    const controller = useEffectOwnedResource(
      () =>
        new ChatboxController({
          onSend: handleSend,
          onBeforeSend: handleBeforeSend,
          enqueueOptimistic: handleEnqueueOptimistic,
          cacheKey,
          chatboxData,
          getPlaceholder:
            placeholder === undefined
              ? undefined
              : () => {
                  const currentPlaceholder = placeholderRef.current;
                  return typeof currentPlaceholder === 'function'
                    ? currentPlaceholder()
                    : (currentPlaceholder ?? '');
                },
          getTelemetryContext,
          getSendSnapshot,
        }),
      currentController => {
        currentController.saveCache();
        currentController.destroy();
      },
      [cacheKey, chatboxData, onBeforeSend],
    );

    if (!controller) return null;

    return (
      <ChatboxContent
        {...props}
        controller={controller}
        forwardedRef={ref}
        getTelemetryContext={getTelemetryContext}
      />
    );
  }),
);
