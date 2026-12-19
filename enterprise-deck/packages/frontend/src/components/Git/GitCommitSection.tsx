import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  CheckIcon,
  LoadingIcon,
  PlusAddIcon,
  RefreshCwIcon,
  UploadIcon,
} from '@verdent/design/icons';
import { Button, IconButton, Textarea, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { GitGenerateColorIcon, GitGenerateLightColorIcon } from '../../generated/icons';
import { appController } from '../../models/AppController';
import { GitModel } from '../../models/GitModel';
import { logExplorerClick } from '../ProjectPage/SessionLayout/logExplorer';
import './GitCommitSection.css';

export interface GitCommitSectionProps {
  model: GitModel;
}

const GitGenerateButtonIcon = ({ size = 16 }: { size?: number }) => (
  <>
    <GitGenerateLightColorIcon size={size} className='dark:hidden' />
    <GitGenerateColorIcon size={size} className='hidden dark:block' />
  </>
);

export const GitCommitSection = observer((props: GitCommitSectionProps) => {
  useLingui();
  const { model } = props;
  const commitShortcut = appController.shortcut.format('workbench.git.commit') || 'Ctrl + Enter';
  const generateCommitMessageTooltip = model.isGeneratingCommitMessage
    ? t`Generating…`
    : t`Generate commit message with AI`;

  useEffect(() => {
    const dispose = appController.shortcut.listenCommand('workbench.git.commit', () => {
      if (!model.isCommitting) {
        model.commit();
      }
    });
    return () => dispose();
  }, [model]);

  const renderButtons = () => {
    if (model.isContinueMode) {
      return (
        <div className='commit-buttons-container flex flex-col-reverse gap-1'>
          <Button
            onPress={() => model.abortMergeOrRebase()}
            isDisabled={model.isCommitting}
            variant='secondary'
            size={32}
            className='w-full whitespace-nowrap'
          >
            <Trans>Abort</Trans>
          </Button>
          <Tooltip
            content={model.isCommitting ? t`Continuing…` : t`Continue merge/rebase`}
            triggerClassName='flex w-full'
          >
            <Button
              onPress={() => model.continueMergeOrRebase()}
              isDisabled={model.isCommitting}
              variant='brand'
              size={32}
              className='w-full'
            >
              {model.isCommitting ? (
                <LoadingIcon className='animate-spin flex-shrink-0' />
              ) : (
                <CheckIcon className='flex-shrink-0' />
              )}
              <span className='continue-text whitespace-nowrap leading-[20px]'>
                {model.isCommitting ? <Trans>Continuing…</Trans> : <Trans>Continue</Trans>}
              </span>
            </Button>
          </Tooltip>
        </div>
      );
    }

    return (
      <Button
        onPress={() => {
          if (model.staged.length === 0 && model.allUnstaged.length > 0) {
            logExplorerClick('source_control', 'stage_all');
            model.stageAll();
          } else if (model.staged.length > 0 && model.commitMessage.trim().length === 0) {
            logExplorerClick('source_control', 'generate_message');
            model.generateCommitMessage();
          } else if (model.hasChanges) {
            logExplorerClick('source_control', 'commit');
            model.commit();
          } else if (model.canSync) {
            model.syncChanges();
          } else if (model.canPublish) {
            model.publish();
          } else {
            logExplorerClick('source_control', 'commit');
            model.commit();
          }
        }}
        isDisabled={
          model.isCommitting ||
          model.isGeneratingCommitMessage ||
          model.isSyncing ||
          model.isPushing ||
          (!model.hasChanges && !model.canSync && !model.canPublish)
        }
        variant='brand'
        size={32}
        className='w-full'
      >
        {model.isPushing ? (
          <>
            <LoadingIcon className='animate-spin' />
            <Trans>Publishing…</Trans>
          </>
        ) : model.isSyncing ? (
          <>
            <LoadingIcon className='animate-spin' />
            <Trans>Syncing…</Trans>
          </>
        ) : model.isCommitting ? (
          <>
            <LoadingIcon className='animate-spin' />
            <Trans>Committing…</Trans>
          </>
        ) : model.isGeneratingCommitMessage ? (
          <>
            <LoadingIcon className='animate-spin' />
            <Trans>Generating…</Trans>
          </>
        ) : model.staged.length === 0 && model.allUnstaged.length > 0 ? (
          <>
            <PlusAddIcon />
            <Trans>Stage All</Trans>
          </>
        ) : model.staged.length > 0 && model.commitMessage.trim().length === 0 ? (
          <>
            <GitGenerateButtonIcon />
            <Trans>Generate message</Trans>
          </>
        ) : model.hasChanges ? (
          <>
            <CheckIcon />
            <Trans>Commit</Trans>
          </>
        ) : model.canSync ? (
          <>
            <RefreshCwIcon />
            <Trans>Sync Changes</Trans>
            {model.ahead > 0 && ` ${model.ahead}↑`}
            {model.behind > 0 && ` ${model.behind}↓`}
          </>
        ) : model.canPublish ? (
          <>
            <UploadIcon />
            <Trans>Publish</Trans>
          </>
        ) : (
          <>
            <CheckIcon />
            <Trans>Commit</Trans>
          </>
        )}
      </Button>
    );
  };

  return (
    <div className='flex-shrink-0 px-3 py-2 space-y-2'>
      <div className='relative'>
        <Textarea
          aria-label={t`Commit message`}
          minRows={1}
          maxRows={12}
          placeholder={`${t`Message`} (${commitShortcut} ${t`to commit on`} "${model.branch}")`}
          value={model.commitMessage}
          onValueChange={value => model.setCommitMessage(value)}
          onFocus={() => appController.shortcut.addContext('gitCommitFocused')}
          onBlur={() => appController.shortcut.removeContext('gitCommitFocused')}
          classNames={{
            inputWrapper: '!min-h-8 !rounded-[8px] !px-1 !py-1',
            innerWrapper: '!items-start !gap-0',
            input:
              '!min-h-6 !px-1 !py-0 !text-[13px] !leading-5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden',
          }}
          endContent={
            <IconButton
              icon={
                model.isGeneratingCommitMessage ? (
                  <LoadingIcon className='animate-spin' />
                ) : (
                  <GitGenerateButtonIcon />
                )
              }
              size={24}
              tooltip={generateCommitMessageTooltip}
              placement='top'
              onPress={() => {
                logExplorerClick('source_control', 'generate_message_with_ai_button');
                model.generateCommitMessage();
              }}
              isDisabled={model.staged.length === 0 || model.isGeneratingCommitMessage}
              className='shrink-0 text-black-clear-45-v2'
              aria-label={t`Generate commit message with AI`}
            />
          }
        />
      </div>

      {renderButtons()}
    </div>
  );
});
