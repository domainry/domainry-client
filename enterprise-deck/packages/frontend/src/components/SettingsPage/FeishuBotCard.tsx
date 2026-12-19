import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button, Spinner } from '@verdent/design';
import { Check, ClipboardCopy, Eye, EyeOff, X } from 'lucide-react';
import { useState } from 'react';

import { toastController } from '@/components/Toast';
import { appController } from '../../models/AppController';

export interface FeishuBot {
  bot_name: string;
  app_id: string;
  has_app_secret: boolean;
  has_encrypt_key: boolean;
  has_verification_token: boolean;
  oauth_callback_url: string;
  webhook_url: string;
  app_secret?: string;
  encrypt_key?: string;
  verification_token?: string;
  workspace_id?: string;
  workspace_name?: string;
  create_time: number;
  update_time: number;
}

interface FeishuBotCardProps {
  bot: FeishuBot;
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
    >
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

export function FeishuBotCard({
  bot,
  isRevealed,
  isRevealing,
  onDelete,
  isDeleting,
  onRevealSecrets,
  onHideSecrets,
  onUpdateWorkspace,
}: FeishuBotCardProps) {
  const hasAnySecret = bot.has_app_secret || bot.has_encrypt_key || bot.has_verification_token;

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
          <div className='text-sm font-medium text-black-clear-85-v2'>{bot.bot_name}</div>
        </div>
        <div className='flex items-center gap-2 shrink-0'>
          {hasAnySecret && (
            <button
              type='button'
              className='text-black-clear-45-v2 transition-opacity hover:opacity-80 disabled:opacity-30'
              disabled={isRevealing}
              onClick={isRevealed ? onHideSecrets : onRevealSecrets}
              title={isRevealed ? t`Hide secrets` : t`Reveal secrets`}
             data-testid='feishu-bot-card-button-isrevealed-t-hide-secrets-t-reveal-secrets'>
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
        <SecretField
          label='App secret'
          hasValue={bot.has_app_secret}
          revealedValue={bot.app_secret}
          isRevealed={isRevealed}
        />
        <SecretField
          label='Verification token'
          hasValue={bot.has_verification_token}
          revealedValue={bot.verification_token}
          isRevealed={isRevealed}
        />
        <SecretField
          label='Encrypt key'
          hasValue={bot.has_encrypt_key}
          revealedValue={bot.encrypt_key}
          isRevealed={isRevealed}
        />
      </div>

      <div className='space-y-2 border-t border-black-clear-6-v2 pt-2'>
        <UrlRow label={t`Webhook URL (event subscription)`} url={bot.webhook_url} />
        <UrlRow label={t`OAuth callback URL`} url={bot.oauth_callback_url} />
      </div>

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
           data-testid='feishu-bot-card-select'>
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
