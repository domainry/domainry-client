import { t } from '@lingui/core/macro';
import { AheadIcon, EditPencilIcon } from '@verdent/design/icons';
import { IconButton, Tooltip } from '@verdent/design/v2';
import type {
  NextActionBody,
  NextActionCodeReviewData,
  NextActionSkillData,
  NextActionTaskChangesData,
  UserMessageBlock,
} from '@verdent/shared';
import { BUILTIN_SUBAGENT_NAMES } from '@verdent/shared/constants';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Motion } from '@/components/Motion';
import { useProductCapabilities } from '@/contexts/ProductCapabilitiesContext';
import { nextPromptPluginAuthorizationController } from '@/components/NextPromptPluginAuthorization/nextPromptPluginAuthorization';
import { appController } from '@/models/AppController';
import { ipcService } from '@/services/IPCService';
import { createTabContextFromProject } from '@/utils/createTabContext';
import { ensureSkillInstalled } from '@/utils/ensureSkillInstalled';
import { useChatTurnItem } from '../context/ChatTurnItemContenxt';
import { useChatMessageContext } from '../hooks/useChatMessageContext';
import { logNextActionClick, logNextActionDisplay } from './logNextAction';

export type ActionItem =
  | { type: 'prompt'; prompt: string; reason?: string; plugin?: string }
  | { type: 'code_review'; data: NextActionCodeReviewData['data'] }
  | { type: 'skill'; data: NextActionSkillData['data'] }
  | { type: 'task_changes'; data: NextActionTaskChangesData['data'] };

export const buildNextActionItems = (
  nextActions: NextActionBody[],
  options: {
    managerMode?: boolean;
    reviewerDisabled?: boolean;
    plannerEnabled?: boolean;
    reviewerEnabled?: boolean;
    hostedIntegrationService?: boolean;
  },
): ActionItem[] => {
  return nextActions.flatMap((action): ActionItem[] => {
    switch (action.action_type) {
      case 'next_prompts':
        if (options.plannerEnabled === false) return [];
        return action.data.prompts.flatMap((item, index) => {
          const alignedPlugin = action.data.plugins?.[index] || undefined;
          const text =
            typeof item === 'string'
              ? item
              : typeof (item as { prompt?: unknown }).prompt === 'string'
                ? (item as { prompt: string }).prompt
                : null;
          if (!text) return [];
          const plugin = typeof item === 'string' ? alignedPlugin : item.plugin || alignedPlugin;
          if (options.hostedIntegrationService === false && plugin) return [];
          if (typeof item === 'string') {
            return [
              {
                type: 'prompt' as const,
                prompt: text,
                ...(plugin ? { plugin } : {}),
              },
            ];
          }
          return [
            {
              type: 'prompt' as const,
              prompt: text,
              reason: item.reason,
              plugin,
            },
          ];
        });
      case 'code_review':
        if (options.managerMode || options.reviewerDisabled || options.reviewerEnabled === false) {
          return [];
        }
        return [{ type: 'code_review' as const, data: action.data }];
      case 'skill':
        if (options.managerMode) return [];
        return [{ type: 'skill' as const, data: action.data }];
      case 'task_changes':
        return [];
      default:
        return [];
    }
  });
};

const REVIEWER_SUBAGENT_DEFAULTS = {
  color: 'dark-green' as const,
  description: 'Multi-model code review with three reviewers and synthesis.',
};

const nextActionButtonClassName =
  'flex min-w-0 cursor-pointer items-center gap-[10px] rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-3.5 py-[5px] text-sm leading-[22px] text-black-clear-85-v2 transition-colors hover:bg-background-feed-AI-background-hover-v2';
const nextActionIconButtonClassName =
  'shrink-0 text-black-clear-45-v2 data-[hover=true]:!bg-black-clear-4-v2 data-[hover=true]:!text-black-clear-85-v2 data-[pressed=true]:!bg-black-clear-6-v2 data-[pressed=true]:!text-black-clear-85-v2';

const NextActionEditButton = ({ onPress }: { onPress: () => void }) => (
  <IconButton
    size={20}
    icon={<EditPencilIcon size={14} />}
    tooltip={t`Insert to input`}
    placement='top'
    className={nextActionIconButtonClassName}
    onClick={event => event.stopPropagation()}
    onKeyDown={event => event.stopPropagation()}
    onPress={onPress}
  />
);

const NextActionSendButton = ({ onPress }: { onPress: () => void }) => (
  <IconButton
    size={20}
    icon={<AheadIcon size={12} />}
    tooltip={t`Send`}
    placement='top'
    className={nextActionIconButtonClassName}
    onClick={event => event.stopPropagation()}
    onKeyDown={event => event.stopPropagation()}
    onPress={onPress}
  />
);

export const NextActionPanel = observer(() => {
  const { hostedIntegrationService } = useProductCapabilities();
  const {
    chatboxRef,
    session,
    workspace,
    project,
    managerMode,
  } = useChatMessageContext();
  const hasLoggedDisplay = useRef(false);
  const reviewerSubagentRef = useRef<{ color: string; description: string }>(
    REVIEWER_SUBAGENT_DEFAULTS,
  );

  // Check if subagents are disabled
  const [reviewerDisabled, setReviewerDisabled] = useState(false);

  useEffect(() => {
    // Check Reviewer subagent status
    ipcService.subagents
      .findByName(BUILTIN_SUBAGENT_NAMES.REVIEWER)
      .then(result => {
        if (result) {
          reviewerSubagentRef.current = { color: result.color, description: result.description };
          setReviewerDisabled(result.disabled ?? false);
        }
      })
      .catch(() => {});
  }, []);

  const lastTurn = useChatTurnItem();
  // Filter nextActions based on subagent status
  const nextActions = useMemo(() => {
    return (lastTurn?.nextActions ?? []).filter(action => {
      // Filter out code_review actions if Reviewer is disabled
      if (action.action_type === 'code_review' && reviewerDisabled) {
        return false;
      }
      return true;
    });
  }, [lastTurn?.nextActions, reviewerDisabled]);
  const prevWipRef = useRef(lastTurn?.wip);
  const shouldAnimateRef = useRef(false);

  if (prevWipRef.current && !lastTurn?.wip && lastTurn?.turnResult?.statusCode === 'success') {
    shouldAnimateRef.current = true;
  } else if (lastTurn?.wip) {
    shouldAnimateRef.current = false;
  }

  useEffect(() => {
    prevWipRef.current = lastTurn?.wip;
  }, [lastTurn?.wip]);

  useEffect(() => {
    hasLoggedDisplay.current = false;
  }, [session.id]);

  const allPrompts = nextActions
    .filter(a => a.action_type === 'next_prompts')
    .flatMap(a => a.data.prompts.map(item => (typeof item === 'string' ? { prompt: item } : item)));

  const hasCodeReview = nextActions.some(a => a.action_type === 'code_review');
  const hasSkill = nextActions.some(a => a.action_type === 'skill');
  const hasTaskChanges = nextActions.some(a => a.action_type === 'task_changes');

  const actionTypesKey = nextActions.map(a => a.action_type).join(',');

  useEffect(() => {
    if (lastTurn?.wip || lastTurn?.turnResult?.statusCode !== 'success') return;
    if (
      (allPrompts.length > 0 || hasCodeReview || hasSkill || hasTaskChanges) &&
      !hasLoggedDisplay.current
    ) {
      hasLoggedDisplay.current = true;
      const project = appController.getProject(session.projectId);
      const actionTypes = actionTypesKey.split(',').filter(Boolean);
      logNextActionDisplay(
        { session, project, workspace },
        allPrompts.map(p => p.prompt),
        actionTypes,
      );
    }
  }, [
    allPrompts.length,
    hasCodeReview,
    hasSkill,
    hasTaskChanges,
    actionTypesKey,
    lastTurn?.wip,
    lastTurn?.turnResult?.statusCode,
    session.id,
    workspace.id,
  ]);

  const handlePromptSelect = useCallback(
    (item: Extract<ActionItem, { type: 'prompt' }>) => {
      const { prompt, plugin } = item;
      const project = appController.getProject(session.projectId);
      logNextActionClick({ session, project, workspace }, 'next_action', prompt);
      ipcService.nextAction.record({
        workspace_id: workspace.id,
        prediction_type: 'prompt',
        is_clicked: true,
      });

      const content = [
        { type: 'paragraph' as const, content: [{ type: 'text' as const, text: prompt }] },
      ];
      const chatbox = chatboxRef.current;
      void nextPromptPluginAuthorizationController.requestSend({
        sessionId: String(session.id),
        projectId: session.projectId,
        prompt,
        pluginId: plugin,
        onSend: () => {
          void chatbox?.send('suggestion', content);
        },
      });
    },
    [chatboxRef, session, workspace],
  );

  const handlePromptInsert = useCallback(
    (prompt: string) => {
      const project = appController.getProject(session.projectId);
      logNextActionClick({ session, project, workspace }, 'next_action_edit', prompt);
      ipcService.nextAction.record({
        workspace_id: workspace.id,
        prediction_type: 'prompt',
        is_clicked: true,
      });

      chatboxRef.current?.editor?.commands.insertContent(prompt);
      chatboxRef.current?.focus();
    },
    [chatboxRef, session, workspace],
  );

  const handleCodeReviewClick = useCallback(() => {
    const project = appController.getProject(session.projectId);
    logNextActionClick({ session, project, workspace }, 'code_review', '@Review');
    ipcService.nextAction.record({
      workspace_id: workspace.id,
      prediction_type: 'cr',
      is_clicked: true,
    });

    const { color, description } = reviewerSubagentRef.current;
    const content: UserMessageBlock[] = [
      {
        type: 'paragraph' as const,
        content: [
          {
            type: 'mention' as const,
            subtype: 'subagent' as const,
            name: BUILTIN_SUBAGENT_NAMES.REVIEWER,
            color,
            description,
          },
          { type: 'text' as const, text: ` ${t`Review All`}` },
        ],
      },
    ];

    chatboxRef.current?.send('suggestion', content);
  }, [chatboxRef, session, workspace]);

  const handleCodeReviewInsert = useCallback(() => {
    const project = appController.getProject(session.projectId);
    logNextActionClick({ session, project, workspace }, 'code_review_edit', '@Review');
    ipcService.nextAction.record({
      workspace_id: workspace.id,
      prediction_type: 'cr',
      is_clicked: true,
    });

    const { color, description } = reviewerSubagentRef.current;
    chatboxRef.current?.editor
      ?.chain()
      .focus()
      .insertContent([
        {
          type: 'mention',
          attrs: {
            title: BUILTIN_SUBAGENT_NAMES.REVIEWER,
            text: BUILTIN_SUBAGENT_NAMES.REVIEWER,
            color,
            description,
            type: 'subagent',
          },
        },
        { type: 'text', text: ' ' },
      ])
      .run();
    chatboxRef.current?.focus();
  }, [chatboxRef, session, workspace]);

  const handleSkillClick = useCallback(
    async (skillName: string) => {
      const proj = appController.getProject(session.projectId);
      logNextActionClick({ session, project: proj, workspace }, 'skill', skillName);
      ipcService.nextAction.record({
        workspace_id: workspace.id,
        prediction_type: 'skill',
        is_clicked: true,
      });

      const skill = await ensureSkillInstalled(skillName, { workspacePath: workspace.path });
      if (!skill) return;

      const content: UserMessageBlock[] = [
        {
          type: 'paragraph' as const,
          content: [
            {
              type: 'mention' as const,
              subtype: 'skill' as const,
              name: skill.name,
              skillId: skill.id,
              description: skill.description,
            },
            { type: 'text' as const, text: ' ' },
          ],
        },
      ];
      chatboxRef.current?.send('suggestion', content);
    },
    [chatboxRef, session, workspace, project.id],
  );

  const handleSkillInsert = useCallback(
    async (skillName: string) => {
      const proj = appController.getProject(session.projectId);
      logNextActionClick({ session, project: proj, workspace }, 'skill_edit', skillName);
      ipcService.nextAction.record({
        workspace_id: workspace.id,
        prediction_type: 'skill',
        is_clicked: true,
      });

      const skill = await ensureSkillInstalled(skillName, { workspacePath: workspace.path });
      if (!skill) return;

      chatboxRef.current?.editor
        ?.chain()
        .focus()
        .insertContent([
          {
            type: 'mention',
            attrs: {
              type: 'skill',
              title: skill.displayName || skill.name,
              text: skill.name,
              skillId: skill.id,
              description: skill.description,
            },
          },
          { type: 'text', text: ' ' },
        ])
        .run();
      chatboxRef.current?.focus();
    },
    [chatboxRef, session, workspace, project.id],
  );

  const handleTaskChangesClick = useCallback(() => {
    const proj = appController.getProject(session.projectId);
    logNextActionClick({ session, project: proj, workspace }, 'task_changes', 'task_changes');
    ipcService.nextAction.record({
      workspace_id: workspace.id,
      prediction_type: 'task_changes',
      is_clicked: true,
    });

    const layout = project.activeSessionLayout;
    if (layout) {
      layout.openPanelByType('leftPanel');
      layout.setLeftSidebarActiveTab('git');

      const gitModel = workspace.multiRepoModel?.activeGitModel;
      if (gitModel) {
        const firstChange = gitModel.unstaged[0] || gitModel.untracked[0] || gitModel.staged[0];
        if (firstChange) {
          const isStaged = !gitModel.unstaged[0] && !gitModel.untracked[0];
          const context = createTabContextFromProject(project);
          layout.openGitDiffInEditor(firstChange.path, isStaged, context, gitModel.workingDir);
        }
      }
    }
  }, [session, workspace, project]);

  const allItems = buildNextActionItems(nextActions, {
    managerMode,
    plannerEnabled: appController.isPlannerEnabled,
    reviewerEnabled: appController.isReviewerEnabled,
    hostedIntegrationService,
  });

  // Hide once the user has triggered a new turn (it now lives in
  // `pendingTurns` and is not yet in `chatTurns`). Without this guard the
  // previous turn's chips would linger — and even render twice, since both
  // the last `chatTurns` turn and the pending turn force `isLastTurn=true`.
  if (session.pendingTurns.length > 0) {
    return null;
  }
  if (lastTurn?.turnResult?.statusCode !== 'success' || allItems.length === 0) {
    return null;
  }
  return (
    <div className='mt-2 flex w-full max-w-full flex-col items-start gap-2 border-t-[0.5px] border-border-clear-10-6-v2 pt-3'>
      {allItems.map((item, index) => (
        <ActionItemComponent
          key={index}
          item={item}
          index={index}
          shouldAnimate={shouldAnimateRef.current}
          onPromptSelect={handlePromptSelect}
          onPromptInsert={handlePromptInsert}
          onCodeReviewClick={handleCodeReviewClick}
          onCodeReviewInsert={handleCodeReviewInsert}
          onSkillClick={handleSkillClick}
          onSkillInsert={handleSkillInsert}
          onTaskChangesClick={handleTaskChangesClick}
        />
      ))}
    </div>
  );
});

const ActionItemComponent = ({
  item,
  index,
  shouldAnimate,
  onPromptSelect,
  onPromptInsert,
  onCodeReviewClick,
  onCodeReviewInsert,
  onSkillClick,
  onSkillInsert,
  onTaskChangesClick,
}: {
  item: ActionItem;
  index: number;
  shouldAnimate: boolean;
  onPromptSelect: (item: Extract<ActionItem, { type: 'prompt' }>) => void;
  onPromptInsert: (prompt: string) => void;
  onCodeReviewClick: () => void;
  onCodeReviewInsert: () => void;
  onSkillClick: (skillName: string) => void;
  onSkillInsert: (skillName: string) => void;
  onTaskChangesClick: () => void;
}) => {
  const animationDelay = 0.5 + index * 0.1;

  if (item.type === 'prompt') {
    const promptButtonContent = (
      <div
        role='button'
        tabIndex={0}
        className={nextActionButtonClassName}
        onClick={() => onPromptSelect(item)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPromptSelect(item);
          }
        }}
      >
        <span className='min-w-0 flex-1 whitespace-normal break-words'>{item.prompt}</span>
        <span className='flex shrink-0 items-center gap-2'>
          <NextActionEditButton onPress={() => onPromptInsert(item.prompt)} />
          <NextActionSendButton onPress={() => onPromptSelect(item)} />
        </span>
      </div>
    );

    return (
      <Motion
        className='group flex max-w-full min-w-0 items-center gap-2'
        initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={shouldAnimate ? { delay: animationDelay, duration: 0.4 } : undefined}
      >
        {item.reason ? (
          <Tooltip content={item.reason} placement='top' delay={300}>
            {promptButtonContent}
          </Tooltip>
        ) : (
          promptButtonContent
        )}
      </Motion>
    );
  }

  if (item.type === 'skill') {
    const skillData = item.data as NextActionSkillData['data'];
    const skillButtonContent = (
      <div
        role='button'
        tabIndex={0}
        className={nextActionButtonClassName}
        onClick={() => onSkillClick(skillData.skill_name)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSkillClick(skillData.skill_name);
          }
        }}
      >
        <span className='min-w-0 flex-1 whitespace-normal break-words'>
          {t`Use skill ${skillData.skill_name}`}
        </span>
        <span className='flex shrink-0 items-center gap-2'>
          <NextActionEditButton onPress={() => onSkillInsert(skillData.skill_name)} />
          <NextActionSendButton onPress={() => onSkillClick(skillData.skill_name)} />
        </span>
      </div>
    );

    return (
      <Motion
        className='group flex max-w-full min-w-0 items-center gap-2'
        initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={shouldAnimate ? { delay: animationDelay, duration: 0.4 } : undefined}
      >
        {skillData.reason ? (
          <Tooltip content={skillData.reason} placement='top' delay={300}>
            {skillButtonContent}
          </Tooltip>
        ) : (
          skillButtonContent
        )}
      </Motion>
    );
  }

  if (item.type === 'task_changes') {
    const taskChangesData = item.data as NextActionTaskChangesData['data'];
    const taskChangesButtonContent = (
      <div
        role='button'
        tabIndex={0}
        className={nextActionButtonClassName}
        onClick={onTaskChangesClick}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTaskChangesClick();
          }
        }}
      >
        <span className='min-w-0 flex-1 whitespace-normal break-words'>{t`view all changes`}</span>
        <NextActionSendButton onPress={onTaskChangesClick} />
      </div>
    );

    return (
      <Motion
        className='max-w-full min-w-0'
        initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={shouldAnimate ? { delay: animationDelay, duration: 0.4 } : undefined}
      >
        {taskChangesData.reason ? (
          <Tooltip content={taskChangesData.reason} placement='top' delay={300}>
            {taskChangesButtonContent}
          </Tooltip>
        ) : (
          taskChangesButtonContent
        )}
      </Motion>
    );
  }

  const buttonContent = (
    <div
      role='button'
      tabIndex={0}
      className={nextActionButtonClassName}
      onClick={onCodeReviewClick}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onCodeReviewClick();
        }
      }}
    >
      <span className='min-w-0 flex-1 whitespace-normal break-words'>{t`review code changes`}</span>
      <span className='flex shrink-0 items-center gap-2'>
        <NextActionEditButton onPress={onCodeReviewInsert} />
        <NextActionSendButton onPress={onCodeReviewClick} />
      </span>
    </div>
  );

  return (
    <Motion
      className='group flex max-w-full min-w-0 items-center gap-2'
      initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={shouldAnimate ? { delay: animationDelay, duration: 0.4 } : undefined}
    >
      {item.data.reason ? (
        <Tooltip content={item.data.reason} placement='top' delay={300}>
          {buttonContent}
        </Tooltip>
      ) : (
        buttonContent
      )}
    </Motion>
  );
};
