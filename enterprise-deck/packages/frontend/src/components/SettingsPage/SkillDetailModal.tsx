import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { Link } from '@tiptap/extension-link';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { ClosureIcon, DeleteIcon, Folder2Icon, SendToChatIcon } from '@verdent/design/icons';
import { Button, IconButton, LoadingLottie, LoadingText, Modal } from '@verdent/design/v2';
import type { SkillDetail } from '@verdent/main/types';
import { common, createLowlight } from 'lowlight';
import { useEffect, useMemo, useState } from 'react';
import { Markdown } from 'tiptap-markdown';
import { BuiltinSkillBadge } from '../Skill/BuiltinSkillBadge';
import { useTheme } from '../ThemeContext';
import { SkillIcon } from './SkillIcon';
import { getSkillDescription } from './skillDescriptionI18n';
import '../FileEditor/tiptap.css';

const lowlight = createLowlight(common);

interface SkillDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  skill: SkillDetail | null;
  loading?: boolean;
  onInstall?: () => void;
  onInstallAndApply?: () => void;
  onDelete?: () => void;
  onOpen?: () => void;
  onTry?: () => void;
  installing?: boolean;
  actionPolicy?: {
    hideUndeletableAction?: boolean;
    hideInstalledActions?: boolean;
    showReadOnlyDeleteAction?: boolean;
  };
}

type InstallActionType = 'install' | 'installAndApply' | null;

function stripYamlFrontmatter(markdown: string): string {
  const frontmatterRegex = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;
  return markdown.replace(frontmatterRegex, '');
}

export const SkillDetailModal = ({
  isOpen,
  onClose,
  skill,
  loading,
  onInstall,
  onInstallAndApply,
  onDelete,
  onOpen,
  onTry,
  installing,
  actionPolicy,
}: SkillDetailModalProps) => {
  const { i18n } = useLingui();
  const { theme } = useTheme();
  const [activeInstallAction, setActiveInstallAction] = useState<InstallActionType>(null);

  const markdown = useMemo(() => stripYamlFrontmatter(skill?.markdown ?? ''), [skill?.markdown]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3, 4, 5, 6] },
          codeBlock: false,
          link: false,
        }),
        CodeBlockLowlight.configure({ lowlight }),
        Link.configure({
          openOnClick: false,
          HTMLAttributes: { class: 'underline cursor-pointer' },
        }),
        Markdown.configure({ html: false }),
        Table.configure({ resizable: true }),
        TableRow,
        TableCell.extend({
          addAttributes() {
            return {
              ...this.parent?.(),
              textAlign: {
                default: null,
                parseHTML: element =>
                  element.getAttribute('data-text-align') || element.style.textAlign || null,
                renderHTML: attributes => {
                  if (!attributes.textAlign) return {};
                  return {
                    'data-text-align': attributes.textAlign,
                    style: `text-align: ${attributes.textAlign}`,
                  };
                },
              },
            };
          },
        }),
        TableHeader.extend({
          addAttributes() {
            return {
              ...this.parent?.(),
              textAlign: {
                default: null,
                parseHTML: element =>
                  element.getAttribute('data-text-align') || element.style.textAlign || null,
                renderHTML: attributes => {
                  if (!attributes.textAlign) return {};
                  return {
                    'data-text-align': attributes.textAlign,
                    style: `text-align: ${attributes.textAlign}`,
                  };
                },
              },
            };
          },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
      ],
      content: markdown,
      editable: false,
      editorProps: {
        attributes: {
          spellcheck: 'false',
          class: [
            'tiptap prose prose-sm max-w-none min-h-full p-4 text-[13px] leading-5 text-black-clear-85-v2',
            '[&_p]:!text-[13px] [&_p]:!leading-5 [&_li]:!text-[13px] [&_li]:!leading-5',
            '[&_h1]:!text-[14px] [&_h2]:!text-[14px] [&_h3]:!text-[14px] [&_h4]:!text-[14px]',
            '[&_h1]:!font-semibold [&_h2]:!font-semibold [&_h3]:!font-semibold [&_h4]:!font-semibold',
            '[&_h1]:!leading-[22px] [&_h2]:!leading-[22px] [&_h3]:!leading-[22px] [&_h4]:!leading-[22px]',
          ].join(' '),
        },
      },
    },
    [skill?.id],
  );

  useEffect(() => {
    if (editor) {
      editor.commands.setContent(markdown);
    }
  }, [editor, markdown]);

  const runInstallAction = async (
    action: Exclude<InstallActionType, null>,
    handler?: () => void | Promise<void>,
  ) => {
    if (!handler) return;
    setActiveInstallAction(action);
    try {
      await handler();
    } finally {
      setActiveInstallAction(null);
    }
  };

  if (!skill && !loading) return null;

  const isInstalled = skill?.isInstalled ?? false;
  const isBuiltin = skill?.isBuiltin ?? false;
  const isUndeletable = skill?.isUndeletable ?? false;
  const hideUndeletableAction = actionPolicy?.hideUndeletableAction ?? false;
  const hideInstalledActions = actionPolicy?.hideInstalledActions ?? false;
  const showReadOnlyDeleteAction = actionPolicy?.showReadOnlyDeleteAction ?? false;
  const description = skill ? getSkillDescription(skill, i18n) : '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setActiveInstallAction(null);
        onClose();
      }}
      className='w-[560px] max-w-[calc(100vw-24px)]'
      classNames={{
        wrapper: 'z-[100001]',
        backdrop: 'z-[100001] bg-black/50',
        base: 'border-[0.5px] border-black-clear-10-v2 shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]',
        header: 'px-4 pt-4 pb-3',
        body: 'min-h-0 max-h-none overflow-hidden px-4',
        footer: 'px-4 pb-4 pt-4',
      }}
      header={
        <div className='flex w-full min-w-0 items-start gap-[10px]'>
          <SkillIcon
            iconDark={skill?.iconDark}
            iconLight={skill?.iconLight}
            previewSkillName={skill?.name}
            className='size-8 rounded-[8px]'
          />
          <div className='min-w-0 flex-1'>
            <div className='flex min-w-0 items-center gap-2'>
              <h3 className='truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
                {skill?.displayName}
              </h3>
              {isBuiltin && <BuiltinSkillBadge />}
            </div>
            {description && (
              <p className='mt-0.5 line-clamp-2 text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                {description}
              </p>
            )}
          </div>
          <IconButton
            icon={<ClosureIcon />}
            size={20}
            tooltip={t`Close`}
            className='shrink-0 text-black-clear-45-v2'
            onPress={onClose}
            data-testid='skill-detail-modal-button-t-close'
          />
        </div>
      }
      footerContent={
        hideInstalledActions && !onTry && !showReadOnlyDeleteAction ? null : (
          <div className='flex w-full flex-wrap items-center justify-between gap-2'>
            {showReadOnlyDeleteAction ||
            (!hideInstalledActions &&
              isInstalled &&
              (!isUndeletable || !hideUndeletableAction)) ? (
              <Button
                variant='ghost'
                size={28}
                className={
                  showReadOnlyDeleteAction
                    ? '!min-w-0 cursor-not-allowed px-2 text-black-clear-25-v2 opacity-50 hover:!bg-transparent hover:text-black-clear-25-v2'
                    : '!min-w-0 px-2 text-black-clear-65-v2'
                }
                onPress={onDelete}
                isDisabled={!showReadOnlyDeleteAction && isUndeletable}
                startContent={<DeleteIcon />}
                data-testid='skill-detail-modal-button-delete'
              >
                {showReadOnlyDeleteAction ? t`Delete` : t`Uninstall`}
              </Button>
            ) : (
              <div />
            )}

            <div className='ml-auto flex items-center gap-2'>
              {isInstalled ? (
                <>
                  {!hideInstalledActions && onOpen && (
                    <Button
                      size={32}
                      variant='outline'
                      onPress={onOpen}
                      startContent={<Folder2Icon />}
                    >
                      {t`Open`}
                    </Button>
                  )}
                  {onTry && (
                    <Button
                      size={32}
                      variant='primary'
                      onPress={onTry}
                      startContent={<SendToChatIcon />}
                    >
                      {t`Try in chat`}
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <Button
                    size={32}
                    variant='outline'
                    onPress={() => runInstallAction('install', onInstall)}
                    isLoading={installing && activeInstallAction === 'install'}
                    isDisabled={installing}
                  >
                    {t`Install`}
                  </Button>
                  {onInstallAndApply && (
                    <Button
                      size={32}
                      variant='primary'
                      onPress={() => runInstallAction('installAndApply', onInstallAndApply)}
                      isLoading={installing && activeInstallAction === 'installAndApply'}
                      isDisabled={installing}
                    >
                      {t`Install and apply`}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        )
      }
    >
      <div className='markdown-preview-wrapper skill-detail-markdown flex h-[393px] max-h-[calc(100vh-180px)] min-h-[240px] flex-col overflow-hidden rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'>
        <div className='min-h-0 flex-1 overflow-auto'>
          {loading ? (
            <div className='flex h-full flex-col items-center justify-center gap-2'>
              <LoadingLottie theme={theme} className='size-5' />
              <LoadingText className='text-[12px] text-black-clear-45-v2'>
                {t`Loading…`}
              </LoadingText>
            </div>
          ) : (
            <EditorContent editor={editor} className='h-full' />
          )}
        </div>
      </div>
    </Modal>
  );
};
