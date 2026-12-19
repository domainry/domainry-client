import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button, Spinner } from '@verdent/design';
import { Check, ClipboardCopy, Eye, EyeOff, X } from 'lucide-react';
import { useState } from 'react';

import { toastController } from '@/components/Toast';
import { appController } from '../../models/AppController';

export interface TelegramBot {
  bot_id: string;
  bot_name: string;
  bot_username: string;
  has_bot_token: boolean;
  has_webhook_secret: boolean;
  webhook_url: string;
  webhook_set: boolean;
  bot_token?: string;
  webhook_secret?: string;
  workspace_id?: string;
  workspace_name?: string;
  create_time: number;
  update_time: number;
}

interface TelegramBotCardProps {
  bot: TelegramBot;
  isRevealed: boolean;
  isRevealing: boolean;
  onDelete: () => void;
  isDeleting: boolean;
  onRevealSecrets: () => Promise<void>;
  onHideSecrets: () => void;
  onUpdateWorkspace?: (workspaceId: string) => Promise<void> | void;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    toastController.success({ title: t`Copied` });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type='button'
      className='text-black-clear-45-v2 transition-opacity hover:opacity-80'
      onClick={handleCopy}
      title={label}
     data-testid='telegram-bot-card-button-label'>
      {copied ? <Check size={14} className='text-success-500' /> : <ClipboardCopy size={14} />}
    </button>
  );
}

function SecretField({
  label,
  hasValue,
  revealedValue,
  isRevealed,
}: {
  label: string;
  hasValue: boolean;
  revealedValue?: string;
  isRevealed: boolean;
}) {
  if (!hasValue) {
    return (
      <div className='flex items-center gap-1 text-xs text-black-clear-25-v2'>
        <X size={12} />
        <span>
          {label}: <Trans>Not configured</Trans>
        </span>
      </div>
    );
  }
  return (
    <div className='flex items-center gap-1 text-xs text-black-clear-65-v2'>
      <Check size={12} className='text-success-500' />
      <span>{label}:</span>
      {isRevealed && revealedValue ? (
        <span className='font-mono text-black-clear-85-v2 break-all'>{revealedValue}</span>
      ) : (
        <span className='font-mono'>••••••••</span>
      )}
    </div>
  );
}

function UrlRow({ label, url }: { label: string; url: string }) {
  return (
    <div className='space-y-1'>
      <div className='text-xs text-black-clear-45-v2'>{label}</div>
      <div className='flex items-center gap-2'>
        <span className='flex-1 truncate font-mono text-xs text-black-clear-65-v2 bg-background-deck-overlay-modal-v2 rounded px-2 py-1 border border-black-clear-6-v2'>
          {url}
        </span>
        <CopyButton value={url} label={t`Copy URL`} />
      </div>
    </div>
  );
}

function formatTimestamp(ts: number): string {
  try {
    return new Date(ts * 1000).toLocaleDateString();
  } catch {
    return '';
  }
}

export function TelegramBotCard({
  bot,
  isRevealed,
  isRevealing,
  onDelete,
  isDeleting,
  onRevealSecrets,
  onHideSecrets,
  onUpdateWorkspace,
}: TelegramBotCardProps) {
  const hasAnySecret = bot.has_bot_token || bot.has_webhook_secret;
  const handle = bot.bot_username ? `@${bot.bot_username}` : '';

  const projects = appController.projects;
  const allWorkspaceIds = new Set<string>();
  for (const project of projects) {
    for (const workspace of project.workspaces) {
      if (workspace.id) allWorkspaceIds.add(workspace.id);
    }
  }
  const boundWorkspaceId = (bot.workspace_id ?? '').trim();
  const boundWorkspaceMissing =
    boundWorkspaceId.length > 0 && !allWorkspaceIds.has(boundWorkspaceId) && projects.length > 0;

  return (
    <div className='rounded-xl border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 px-4 py-3 space-y-3'>
      <div className='flex items-start justify-between gap-3'>
        <div>
          <div className='flex items-center gap-2 text-sm font-medium text-black-clear-85-v2'>
            <span>{bot.bot_name || handle || bot.bot_id}</span>
            {handle ? (
              <span className='text-[12px] text-black-clear-45-v2 font-normal'>{handle}</span>
            ) : null}
          </div>
        </div>
        <div className='flex items-center gap-2 shrink-0'>
          {hasAnySecret && (
            <button
              type='button'
              className='text-black-clear-45-v2 transition-opacity hover:opacity-80 disabled:opacity-30'
              disabled={isRevealing}
              onClick={isRevealed ? onHideSecrets : onRevealSecrets}
              title={isRevealed ? t`Hide secrets` : t`Reveal secrets`}
             data-testid='telegram-bot-card-button-isrevealed-t-hide-secrets-t-reveal-secrets'>
              {isRevealing ? (
                <Spinner size='sm' />
              ) : isRevealed ? (
                <EyeOff size={15} />
              ) : (
                <Eye size={15} />
              )}
            </button>
          )}
          <Button
            variant='flat'
            size='sm'
            onClick={onDelete}
            disabled={isDeleting}
            className='text-red-400 hover:text-red-500'
          >
            {isDeleting ? <Spinner size='sm' /> : <Trans>Delete</Trans>}
          </Button>
        </div>
      </div>

      <div className='space-y-1'>
        <div className='flex items-center gap-1 text-xs text-black-clear-65-v2'>
          <span>
            <Trans>Bot ID</Trans>:
          </span>
          <span className='font-mono text-black-clear-85-v2'>{bot.bot_id}</span>
        </div>
        <SecretField
          label='Bot token'
          hasValue={bot.has_bot_token}
          revealedValue={bot.bot_token}
          isRevealed={isRevealed}
        />
        <SecretField
          label='Webhook secret'
          hasValue={bot.has_webhook_secret}
          revealedValue={bot.webhook_secret}
          isRevealed={isRevealed}
        />
        <div className='flex items-center gap-1 text-xs text-black-clear-65-v2'>
          {bot.webhook_set ? (
            <Check size={12} className='text-success-500' />
          ) : (
            <X size={12} className='text-warning-500' />
          )}
          <span>
            <Trans>Webhook</Trans>:
          </span>
          <span>
            {bot.webhook_set ? <Trans>Registered</Trans> : <Trans>Not registered</Trans>}
          </span>
        </div>
      </div>

      {bot.webhook_url ? (
        <div className='space-y-2 border-t border-black-clear-6-v2 pt-2'>
          <UrlRow label={t`Webhook URL`} url={bot.webhook_url} />
        </div>
      ) : null}

      {onUpdateWorkspace && (
        <div className='space-y-1.5 border-t border-black-clear-6-v2 pt-2'>
          <div className='text-xs text-black-clear-45-v2'>
            <Trans>Workspace binding</Trans>
          </div>
          <select
            className='w-full rounded border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 px-2 py-1 text-xs text-black-clear-85-v2'
            value={boundWorkspaceId}
            onChange={event => {
              const next = event.target.value;
              if (next === boundWorkspaceId) return;
              void onUpdateWorkspace(next);
            }}
           data-testid='telegram-bot-card-select'>
            <option value=''>{t`Use default workspace`}</option>
            {boundWorkspaceMissing ? (
              <option value={boundWorkspaceId} disabled>
                {`${boundWorkspaceId} (` + t`unavailable` + ')'}
              </option>
            ) : null}
            {projects.flatMap(project =>
              project.workspaces.map(workspace => (
                <option key={workspace.id} value={workspace.id}>
                  {`${project.name || project.path || project.id} / ${workspace.name || workspace.id}`}
                </option>
              )),
            )}
          </select>
          {boundWorkspaceMissing ? (
            <p className='text-xs text-warning-500'>
              <Trans>
                The previously bound workspace no longer exists. Please pick a different one.
              </Trans>
            </p>
          ) : null}
        </div>
      )}

      <div className='text-xs text-black-clear-25-v2'>
        <Trans>Updated</Trans>: {formatTimestamp(bot.update_time)}
      </div>
    </div>
  );
}
