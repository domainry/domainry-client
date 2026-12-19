import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Editor } from '@monaco-editor/react';
import { BackSideIcon, DeleteIcon } from '@verdent/design/icons';
import { AlertModal, Button, Input, Modal } from '@verdent/design/v2';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

import { ToastWarningColorIcon } from '@/generated/icons';

import { safeExecuteAsync } from '@/utils/safeExecute';
import { ThemeStore } from '../../models/theme';
import { useMonacoThemeReady } from './useMonacoThemeReady';
import { toastController } from '../Toast';

const MAX_CONTENT_LENGTH = 10000;

const PLAN_RULES_FRONT_MATTER_REGEX = /^---\nname:.*\n/;

export type RulesEditorMode = 'create' | 'edit' | 'view';
export type RulesType = 'user-rules' | 'plan-rules';

interface RulesEditorProps {
  type: RulesType;
  mode: RulesEditorMode;
  initialName?: string;
  initialContent?: string;
  onSave: (data: { name?: string; content: string }) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}

export const RulesEditor = observer(
  ({
    type,
    mode,
    initialName = '',
    initialContent = '',
    onSave,
    onCancel,
    onDelete,
  }: RulesEditorProps) => {
    useLingui();
    const themeStore = useService(ThemeStore);
    const themeName = themeStore.useStore(() => themeStore.currentThemeName());
    const isMonacoThemeReady = useMonacoThemeReady();
    const [name, setName] = useState(initialName);
    const [content, setContent] = useState(
      initialContent.replace(PLAN_RULES_FRONT_MATTER_REGEX, '---\n'),
    );
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const isPlanRules = type === 'plan-rules';
    const isCreate = mode === 'create';
    const isView = mode === 'view';
    const isOverLimit = content.length > MAX_CONTENT_LENGTH;

    const getTitle = () => {
      if (isPlanRules) {
        if (isView) return t`View plan rules`;
        return isCreate ? t`Create plan rules` : t`Edit plan rules`;
      }
      if (isView) return t`View user rules`;
      return isCreate ? t`Create user rules` : t`Edit user rules`;
    };

    const checkCanSave = (n: string, c: string) => {
      const overLimit = c.length > MAX_CONTENT_LENGTH;
      return isPlanRules ? n.trim() && c.trim() && !overLimit : c.trim() && !overLimit;
    };

    const handleSave = async () => {
      if (!checkCanSave(name, content)) return;
      if (isPlanRules) {
        await onSave({ name, content });
      } else {
        await onSave({ content });
      }
    };

    const canSave = checkCanSave(name, content);

    const handleCancelClick = async () => {
      // Plan rules only: show confirmation in create/edit when there are unsaved changes
      if (isPlanRules && (isCreate || mode === 'edit')) {
        const hasUnsavedChanges =
          name !== initialName ||
          content !== initialContent.replace(PLAN_RULES_FRONT_MATTER_REGEX, '---\n');
        if (!hasUnsavedChanges) {
          onCancel();
          return;
        }
        const confirmed = await Modal.confirm({
          icon: <ToastWarningColorIcon className='w-6 h-6' />,
          title: t`Are you sure you want to go back?`,
          description: t`Your changes haven't been saved. Are you sure you want to go back?`,
          confirmText: t`Save changes`,
          cancelText: t`Go back`,
          confirmButtonProps: {
            isDisabled: !canSave,
          },
          onConfirm: async () => {
            // Save changes - onSave will handle closing the editor
            const flag = await safeExecuteAsync(handleSave, { fallback: 'error' });
            if (flag === 'error') {
              toastController.error({ title: 'failed to save,try again later' });
              return false;
            }
            return true;
          },
          onCancel: () => {
            // Return true to allow modal to close
            return true;
          },
        });
        // If user clicked "Go back" (confirmed === true from onCancel), close without saving
        if (confirmed === true) {
          onCancel();
        }
      } else {
        // User rules, view mode, etc.: cancel without confirmation
        onCancel();
      }
    };

    const handleDeleteClick = () => {
      setIsDeleteModalOpen(true);
    };

    const handleConfirmDelete = async () => {
      if (!onDelete) return;
      setIsDeleting(true);
      try {
        await onDelete();
      } finally {
        setIsDeleting(false);
        setIsDeleteModalOpen(false);
      }
    };

    return (
      <div className='flex flex-col h-full'>
        <div className='flex items-center justify-between py-3'>
          <div className='flex items-center gap-0.5'>
            <button
              type='button'
              onClick={handleCancelClick}
              className='-ml-1 flex size-6 shrink-0 items-center justify-center rounded-[6px] text-black-clear-65-v2 hover:bg-black-clear-6-v2 hover:text-black-clear-100-v2'
            >
              <BackSideIcon size={16} />
            </button>
            <span className='text-[14px] font-semibold text-black-clear-85-v2'>{getTitle()}</span>
          </div>
          <div className='flex gap-3 items-center'>
            {!isCreate && !isView && onDelete && (
              <DeleteIcon
                size={16}
                className='text-black-clear-45-v2 cursor-pointer rounded hover:text-black-clear-85-v2'
                onClick={handleDeleteClick}
              />
            )}
            <div className='flex gap-2'>
              <Button
                size='sm'
                className='h-8 min-w-[60px] px-4 rounded bg-black-clear-6-v2 text-[13px] font-semibold text-black-clear-85-v2 hover:!bg-black-clear-10-v2'
                onPress={handleCancelClick}
              >
                {isView ? <Trans>Close</Trans> : <Trans>Cancel</Trans>}
              </Button>
              {!isView && (
                <Button
                  size='sm'
                  className='h-8 min-w-[60px] px-4 rounded bg-[#363a3d] text-[13px] font-semibold text-white hover:!bg-[#4a4f52]'
                  isDisabled={!canSave}
                  onPress={handleSave}
                >
                  <Trans>Save</Trans>
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className='flex-1 flex flex-col gap-4 pb-4 overflow-auto'>
          <div className='flex-1 flex flex-col gap-2'>
            {isPlanRules ? (
              <Input
                placeholder={t`Plan_Rules name`}
                value={name}
                onValueChange={setName}
                isReadOnly={isView}
              />
            ) : (
              <div className='flex items-center h-8 px-3 rounded-[4px] bg-black-clear-4-v2'>
                <span className='text-[14px] text-black-clear-85-v2'>AGENTS.md</span>
              </div>
            )}
            <div className='flex-1 rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2 overflow-hidden rules-editor-container relative'>
              {!content && !isView && (
                <div className='absolute top-0 left-0 z-10 pointer-events-none p-0 pt-[1px] pl-[66px] text-[13px] text-black-clear-45-v2 dark:text-clear-300 leading-[19px]'>
                  {isPlanRules ? (
                    <Trans>
                      Define how Verdent should plan and structure its approach.
                      <br />
                      <br />
                      Example:
                      <br />
                      - Break down complex tasks into clear, sequential steps
                      <br />
                      - Always consider edge cases and error handling
                      <br />- Prefer simple, maintainable solutions over clever ones
                    </Trans>
                  ) : (
                    <Trans>
                      Define how Verdent should behave across all conversations
                      <br />
                      <br />
                      Specify global preferences that guide Verdent's responses, reasoning style,
                      and execution behavior.
                      <br />
                      <br />
                      Examples:
                      <br />
                      - Always respond in English
                      <br />
                      - Provide clear and concise explanations before code
                      <br />
                      - Include detailed and well-structured code comments
                      <br />
                      - Prefer functional and modular programming patterns
                      <br />
                      - Highlight trade-offs and potential risks
                      <br />
                      - Suggest improvements or alternative approaches proactively
                      <br />- Avoid unnecessary verbosity unless explicitly requested
                    </Trans>
                  )}
                </div>
              )}
              {isMonacoThemeReady && (
              <Editor
                height='100%'
                defaultLanguage='markdown'
                value={content}
                onChange={value => setContent(value || '')}
                theme={themeName}
                options={{
                  readOnly: isView,
                  domReadOnly: isView,
                  renderLineHighlight: 'none',
                  minimap: { enabled: false },
                  lineNumbers: 'on',
                  wordWrap: 'on',
                  scrollBeyondLastLine: false,
                  fontSize: 13,
                  tabSize: 2,
                  automaticLayout: true,
                  scrollbar: {
                    verticalScrollbarSize: 8,
                    horizontalScrollbarSize: 8,
                  },
                }}
              />
              )}
            </div>
            {!isView && (
              <div className='flex justify-end'>
                <span
                  className={`text-[12px] ${isOverLimit ? 'text-red-500' : 'text-black-clear-45-v2'}`}
                >
                  {content.length.toLocaleString()} / {MAX_CONTENT_LENGTH.toLocaleString()}
                  {isOverLimit && (
                    <span className='ml-1'>
                      <Trans>Character limit exceeded</Trans>
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>
        </div>

        <AlertModal
          isOpen={isDeleteModalOpen}
          onOpenChange={open => !open && setIsDeleteModalOpen(false)}
          size='xs'
          className='max-w-[320px]'
          icon={<ToastWarningColorIcon className='w-6 h-6' />}
          title={t`Delete this item? This can’t be undone.`}
          description={t`This action cannot be undone. Once deleted, the item will be permanently removed.`}
          confirmText={t`Delete`}
          cancelText={t`Cancel`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setIsDeleteModalOpen(false)}
          confirmButtonProps={{
            isLoading: isDeleting,
          }}
        />
      </div>
    );
  },
);
