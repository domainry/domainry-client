import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { SuggestionProps } from '@tiptap/suggestion';
import { Tooltip } from '@verdent/design';
import { BackIcon, SetUpFloatIcon } from '@verdent/design/icons';
import { useCreation, useMemoizedFn } from 'ahooks';
import { observer } from 'mobx-react-lite';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { appController } from '../../../models/AppController';
import { projectKey } from '../../../models/projectSource';
import { ipcService } from '../../../services/IPCService';
import { viewportStore } from '../../../utils/viewport';
import type { InputboxMenuTargetKind } from '../../Chatbox/logChatbox';
import { logInputboxMenuClick, logInputboxMenuDisplay } from '../../Chatbox/logChatbox';
import type { SelectorRef } from '../../Selector';
import { SuggestionPopover } from '../shared/SuggestionPopover';
import type { MentionContext, MentionSource } from './MentionContext';
import { MentionController, type MentionPage, type MentionResult } from './MentionController';
import { getMentionAttrs } from './MentionExtension';
import { MentionList } from './MentionList';
import { MentionSkillQuickActions } from './MentionSkillQuickActions';

export type { MentionSource } from './MentionContext';

const TERMINAL_MENTION_MAX_LINES = 500;
const TERMINAL_MENTION_MAX_CHARS = 16_000;

export interface MentionPopoverProps {
  onClose: () => void;
  context: MentionContext;
  source?: MentionSource;
  editor: SuggestionProps<MentionResult>['editor'];
  query: string;
  clientRect: SuggestionProps<MentionResult>['clientRect'];
  /** The text range to clean up when triggered by @. Not needed for + trigger. */
  range?: SuggestionProps<MentionResult>['range'];
  /**
   * 'popover'（默认）: 包一层 `SuggestionPopover`（floating, anchored to clientRect）。
   * 'plain': 不带容器，仅返回菜单内容；用于宿主自己提供容器（如 mobile BottomSheet）。
   */
  containerVariant?: 'popover' | 'plain';
}

export interface MentionPopoverRef {
  onKeyDown: (event: { event: KeyboardEvent | React.KeyboardEvent }) => boolean;
}

export const MentionPopover = observer(
  forwardRef<MentionPopoverRef, MentionPopoverProps>((props: MentionPopoverProps, ref) => {
    useLingui();
    const {
      onClose,
      context,
      source = 'at',
      editor,
      query,
      clientRect,
      range,
      containerVariant = 'popover',
    } = props;
    const mentionController = useCreation(() => new MentionController(), []);
    const mentionListRef = useRef<SelectorRef>(null);
    const isPlus = source === 'plus';

    useEffect(() => {
      logInputboxMenuDisplay({ source, ...context.getTelemetryContext?.() });
    }, [source, context]);

    const logMenuClick = useMemoizedFn((kind: InputboxMenuTargetKind, concrete = false) => {
      logInputboxMenuClick({
        source,
        kind,
        concrete,
        ...context.getTelemetryContext?.(),
      });
    });

    const handleKeyDown = useMemoizedFn((event: { event: KeyboardEvent | React.KeyboardEvent }) => {
      if (!mentionListRef.current) return false;
      const mentionHandled = mentionController.handleKeyDown(event.event);
      if (mentionHandled) {
        mentionController.handleQuery('', context, source);
        return true;
      }
      return mentionListRef.current.onKeyDown(event);
    });

    useImperativeHandle(ref, () => ({ onKeyDown: handleKeyDown }), [handleKeyDown]);

    const handleQuery = useMemoizedFn((query: string) => {
      mentionController.handleQuery(query, context, source);
    });

    useEffect(() => {
      handleQuery(query);
    }, [query, handleQuery]);

    /** Delete the @ trigger range and insert a mention node */
    const commitMention = useMemoizedFn((item: MentionResult) => {
      const mentionAttrs = getMentionAttrs(item);
      if (!mentionAttrs) return;
      const chain = editor.chain().focus();
      if (range) {
        chain.deleteRange(range);
      }
      chain
        .insertContent([
          { type: 'mention', attrs: mentionAttrs },
          { type: 'text', text: ' ' },
        ])
        .run();
    });

    const renderBack = (title: string, onBack?: () => void) => {
      return (
        <div
          className='flex items-center gap-1 text-button w-fit text-xs'
          onClick={() => {
            if (onBack) {
              onBack();
            } else {
              mentionController.backHome();
            }
            mentionController.handleQuery('', context, source);
          }}
        >
          <BackIcon size={14} />
          {title}
        </div>
      );
    };

    const renderHeader = () => {
      if (mentionController.page === 'home') return null;
      const title = mentionController.getPageTitle(mentionController.page);
      if (!title) return null;

      const onBack =
        mentionController.page === 'project-workspace' ||
        mentionController.page === 'knowledge'
          ? () => mentionController.backPage()
          : undefined;

      return (
        <div className='flex justify-between items-center px-[6px] py-[3px] pb-[5px]'>
          {renderBack(title, onBack)}{' '}
          {mentionController.page === 'subagent' && (
            <Tooltip
              content={t`Subagent settings`}
              classNames={{ base: '!z-[100003]' }}
              style={{ zIndex: 100003 }}
            >
              <SetUpFloatIcon
                className='text-button'
                size={14}
                onClick={() => {
                  appController.openSettings('subagent');
                  onClose?.();
                }}
              />
            </Tooltip>
          )}
          {mentionController.page === 'skill' && !viewportStore.isMobile && (
            <Tooltip
              content={t`Skills settings`}
              classNames={{ base: '!z-[100003]' }}
              style={{ zIndex: 100003 }}
            >
              <SetUpFloatIcon
                className='text-button'
                size={14}
                onClick={() => {
                  if (context.onOpenSkillsSettings) {
                    context.onOpenSkillsSettings();
                  } else {
                    appController.openSettings('skill');
                  }
                  onClose?.();
                }}
              />
            </Tooltip>
          )}
        </div>
      );
    };

    const handleSelect = async (item: MentionResult) => {
      if (item.type === 'action') {
        logMenuClick(item.action.id);
        if (item.action.id === 'create-image') {
          const workspacePath = context.getWorkingDir() || undefined;

          const projectId = context.getProjectId();
          try {
            const transport = context.getTransport?.() ?? ipcService;
            const allSkills = await transport.skills.getSkills({
              workspacePath,
              projectId,
            });
            const skill = allSkills.find(s => s.name === 'create-image');
            if (skill) {
              const skillResult: MentionResult = {
                type: 'skill',
                key: skill.id,
                skill: {
                  id: skill.id,
                  name: skill.name,
                  displayName: skill.displayName,
                  description: skill.description,
                  score: 100,
                  highlights: [],
                  source: skill.source,
                  level: skill.level,
                },
              };
              commitMention(skillResult);
            }
          } catch (error) {
            console.error('[create-image] error:', error);
          }
          onClose();
          return;
        }
        if (item.action.id === 'open-project') {
          onClose();
          void (async () => {
            const project = await context.onOpenProject?.();
            if (project) {
              commitMention({
                type: 'project',
                project: { ...project, score: 0 },
                key: projectKey({ source: project.source, projectId: project.id }),
              });
            }
          })();
          return;
        }

        if (range) {
          editor.chain().focus().deleteRange({ from: range.from, to: range.to }).run();
        }
        context.onPickFiles?.();
        onClose();
        return;
      }
      if (item.type === 'home') {
        logMenuClick(item.option.key);
        mentionController.setPage(item.option.key as MentionPage);
        if (range) {
          editor
            .chain()
            .focus()
            .deleteRange({ from: range.from + 1, to: range.to })
            .run();
        }
        mentionController.handleQuery('', context, source);
        mentionListRef.current?.setIndex(item.option.key === 'project' ? -1 : 0);
      } else if (item.type === 'project') {
        if (item.project.workspaces.length > 1) {
          mentionController.navigateToProjectWorkspaces(item.project);
          if (range) {
            editor
              .chain()
              .focus()
              .deleteRange({ from: range.from + 1, to: range.to })
              .run();
          }
          mentionController.handleQuery('', context, source);
          mentionListRef.current?.setIndex(-1);
        } else {
          logMenuClick(item.type, true);
          commitMention(item);
          if (isPlus) onClose();
        }
      } else if (item.type === 'terminal') {
        logMenuClick(item.type, true);
        const content = await ipcService.terminal.getContent(
          item.terminal.id,
          TERMINAL_MENTION_MAX_LINES,
          TERMINAL_MENTION_MAX_CHARS,
        );
        const finalItem: MentionResult = {
          ...item,
          terminal: { ...item.terminal, selectContent: content ?? '' },
        };
        commitMention(finalItem);
        if (isPlus) onClose();
      } else {
        logMenuClick(item.type, true);
        let finalItem = item;
        if (item.type === 'fs' && item.file.isDirectory && navigator.platform.startsWith('Win')) {
          const file = item.file;
          const filename = file.filename.endsWith('/')
            ? `${file.filename.slice(0, -1)}\\`
            : file.filename;
          finalItem = {
            ...item,
            file: { ...file, filename },
          };
        }
        commitMention(finalItem);
        if (isPlus) onClose();
      }
    };

    const handleOpenKnowledgeChildren = useMemoizedFn(
      (item: Extract<MentionResult, { type: 'knowledge_scope' }>) => {
        if (!item.knowledge.hasChildren) return;
        if (mentionController.page !== 'knowledge') {
          mentionController.setPage('knowledge');
        }
        mentionController.navigateToKnowledgeChildren(item.knowledge);
        if (range) {
          editor
            .chain()
            .focus()
            .deleteRange({ from: range.from + 1, to: range.to })
            .run();
        }
        void mentionController.handleQuery('', context, source);
        mentionListRef.current?.setIndex(0);
      },
    );

    const renderFooter = () => {
      if (mentionController.page !== 'skill') return null;
      return (
        <MentionSkillQuickActions
          context={context}
          onClose={onClose}
          onCommitSkill={commitMention}
          onRefresh={() => mentionController.handleQuery(query, context, source)}
        />
      );
    };

    const mentionBody = (
      // Capture phase preventDefault to keep editor focused when clicking any part of the popover
      <div onMouseDownCapture={e => e.preventDefault()}>
        <MentionList
          ref={mentionListRef}
          isLoading={mentionController.isLoading}
          onSelect={handleSelect}
          onOpenKnowledgeChildren={handleOpenKnowledgeChildren}
          items={mentionController.mentionResult}
          header={renderHeader()}
          footer={renderFooter()}
          // Plain (mobile BottomSheet) hosts already control width; let the list fill it.
          // Mobile mention sheet (Figma 3589:10019): label text-14/22 Regular, row
          // h-40 with py-[9px] / px-[6px] / gap-[8px] / rounded-[4px], to match the
          // 8-item "Please select" sheet spec. Desktop 12/18 + py-[4px] is unchanged.
          containerClassName={
            containerVariant === 'plain'
              ? 'min-h-[40px] w-full px-4 pt-2 pb-2 [&_[role="button"]]:!text-[14px] [&_[role="button"]]:!leading-[22px] [&_[role="button"]]:!h-[40px] [&_[role="button"]]:!py-[9px] [&_[role="button"]]:!px-[6px] [&_[role="button"]]:!gap-[8px] [&_[role="button"]]:!rounded-[4px]'
              : mentionController.page === 'new-project'
                ? 'min-h-[40px] w-[280px] p-[6px] !rounded-[12px] !shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'
              : undefined
          }
        />
      </div>
    );

    if (containerVariant === 'plain') {
      return mentionBody;
    }

    return (
      <SuggestionPopover onClose={onClose} clientRect={clientRect}>
        {mentionBody}
      </SuggestionPopover>
    );
  }),
);
