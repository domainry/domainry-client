import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ArrowRightIcon, CheckIcon, DocumentIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import React, { useContext, useMemo, useState } from 'react';
import { ChatMessageContext } from '@/components/ChatMessage/context/ChatMessageContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { appController } from '@/models/AppController';
import { ipcService } from '@/services/IPCService';
import {
  findKnowledgeProposal,
  parseKnowledgeToolResult,
} from './knowledgeToolPresentation';

function openKnowledge(deepLink: string | undefined, title?: string): void {
  if (deepLink) appController.router?.openKnowledge?.(deepLink, title);
}

const DiffContent: React.FC<{
  beforeText: string;
  afterText: string;
}> = ({ beforeText, afterText }) => (
  <div
    className='grid grid-cols-1 overflow-hidden rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-black-clear-2-v2 md:grid-cols-2'
    data-testid='knowledge-diff'
  >
    <section className='min-w-0 px-3 py-2.5'>
      <div className='mb-1.5 flex items-center gap-1.5 text-[11px] font-medium leading-4 text-black-clear-45-v2'>
        <span className='h-1.5 w-1.5 rounded-full bg-status-error-error-v2' />
        <Trans>Before</Trans>
      </div>
      <pre className='m-0 max-h-[220px] overflow-auto whitespace-pre-wrap break-words font-sans text-[13px] leading-5 text-black-clear-85-v2'>
        {beforeText}
      </pre>
    </section>
    <section className='min-w-0 border-t-[0.5px] border-border-clear-10-6-v2 px-3 py-2.5 md:border-t-0 md:border-l-[0.5px]'>
      <div className='mb-1.5 flex items-center gap-1.5 text-[11px] font-medium leading-4 text-black-clear-45-v2'>
        <span className='h-1.5 w-1.5 rounded-full bg-status-success-success-v2' />
        <Trans>After</Trans>
      </div>
      <pre className='m-0 max-h-[220px] overflow-auto whitespace-pre-wrap break-words font-sans text-[13px] leading-5 text-black-clear-85-v2'>
        {afterText}
      </pre>
    </section>
  </div>
);

const AcceptedKnowledgeResult: React.FC<{
  deepLink?: string;
  pageTitle?: string;
  targetBlockId?: string;
}> = ({ deepLink, pageTitle, targetBlockId }) => (
  <article
    className='flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-3 py-2.5'
    data-knowledge-block-id={targetBlockId}
  >
    <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-black-clear-4-v2 text-brand-500'>
      <DocumentIcon size={15} />
    </span>
    <div className='min-w-0 flex-1 sm:flex sm:items-center sm:gap-2.5'>
      <div className='truncate text-[13px] font-medium leading-5 text-black-clear-85-v2'>
        {pageTitle ?? <Trans>Knowledge document change</Trans>}
      </div>
      <span className='mt-0.5 flex shrink-0 items-center gap-1.5 text-[11px] font-medium leading-4 text-status-success-success-v2 sm:mt-0'>
        <CheckIcon size={13} className='shrink-0' />
        <span>
          <Trans>Saved to Knowledge draft</Trans> · <Trans>Not published</Trans>
        </span>
      </span>
    </div>
    {deepLink && (
      <button
        type='button'
        className='ml-auto flex h-7 shrink-0 items-center gap-1 rounded-[6px] px-1.5 text-[12px] font-medium text-brand-500 transition-colors hover:bg-black-clear-4-v2 hover:text-brand-600'
        onClick={() => openKnowledge(deepLink, pageTitle)}
      >
        <Trans>Open in Knowledge</Trans>
        <ArrowRightIcon size={13} />
      </button>
    )}
  </article>
);

type KnowledgeResult = ReturnType<typeof parseKnowledgeToolResult>;
type KnowledgeProposal = ReturnType<typeof findKnowledgeProposal>;
type KnowledgeWriteInput = {
  operation?: 'create' | 'replace';
  title?: string;
  body?: string;
} | null;

interface KnowledgeConfirmationCardProps {
  result: KnowledgeResult;
  pending: boolean;
  submitting: boolean;
  onRespond: (approved: boolean) => void;
}

const KnowledgeWriteStatusLabel: React.FC<{
  result: KnowledgeResult;
  pending: boolean;
}> = ({ result, pending }) => {
  if (result?.kind === 'knowledge_write_result') {
    return result.state === 'draft' ? <Trans>Draft saved</Trans> : <Trans>Saved to source</Trans>;
  }
  if (result?.kind === 'knowledge_write_cancelled') return <Trans>Declined</Trans>;
  if (result?.kind === 'knowledge_write_authorization_required') {
    return <Trans>Authorization required</Trans>;
  }
  if (result?.kind === 'knowledge_error') return <Trans>Failed</Trans>;
  if (pending) return <Trans>Awaiting confirmation</Trans>;
  return <Trans>Preparing</Trans>;
};

const KnowledgeProposalStatusLabel: React.FC<{
  accepted: boolean;
  cancelled: boolean;
  conflict: boolean;
  failed: boolean;
  status: string | undefined;
}> = ({ accepted, cancelled, conflict, failed, status }) => {
  if (accepted) return <Trans>Draft updated</Trans>;
  if (conflict) return <Trans>Conflict</Trans>;
  if (cancelled) return <Trans>Declined</Trans>;
  if (failed) return <Trans>Failed</Trans>;
  if (status === 'open') return <Trans>Awaiting confirmation</Trans>;
  return <Trans>Preparing</Trans>;
};

function knowledgeProposalStatusClass(
  accepted: boolean,
  cancelled: boolean,
  conflict: boolean,
  failed: boolean,
): string {
  if (accepted) return 'text-status-success-success-v2';
  if (conflict || failed) return 'text-status-error-error-v2';
  if (cancelled) return 'text-black-clear-45-v2';
  return 'text-status-warning-warning-v2';
}

const KnowledgeCommandCard: React.FC<KnowledgeConfirmationCardProps> = ({
  result,
  pending,
  submitting,
  onRespond,
}) => {
  const completed = result?.kind === 'knowledge_command_result';
  const cancelled = result?.kind === 'knowledge_command_cancelled';
  const authorizationRequired = result?.kind === 'knowledge_command_authorization_required';
  const error = result?.kind === 'knowledge_error';
  if (completed && result.effect === 'read') return null;

  return (
    <article className='overflow-hidden rounded-[10px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'>
      <header className='flex items-center justify-between gap-3 px-3 py-2.5'>
        <div className='flex min-w-0 items-center gap-2.5'>
          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-black-clear-4-v2 text-brand-500'>
            <DocumentIcon size={15} />
          </span>
          <div className='min-w-0 truncate text-[13px] font-medium leading-5 text-black-clear-85-v2'>
            <Trans>Knowledge action</Trans>
          </div>
        </div>
        <span
          className={`shrink-0 text-[11px] font-medium ${
            completed
              ? 'text-status-success-success-v2'
              : cancelled
                ? 'text-black-clear-45-v2'
                : authorizationRequired || error
                  ? 'text-status-error-error-v2'
                  : 'text-status-warning-warning-v2'
          }`}
        >
          {completed ? (
            <Trans>Completed</Trans>
          ) : cancelled ? (
            <Trans>Declined</Trans>
          ) : authorizationRequired ? (
            <Trans>Authorization required</Trans>
          ) : error ? (
            <Trans>Failed</Trans>
          ) : pending ? (
            <Trans>Awaiting confirmation</Trans>
          ) : (
            <Trans>Preparing</Trans>
          )}
        </span>
      </header>
      {(pending || authorizationRequired || cancelled || error) && (
        <footer className='flex items-center justify-end gap-2 border-t-[0.5px] border-border-clear-10-6-v2 px-3 py-2.5'>
          {authorizationRequired && (
            <Button
              variant='primary'
              size={28}
              onClick={() => void ipcService.file.openExternal(result.authorizationURL)}
            >
              <Trans>Connect Feishu</Trans>
            </Button>
          )}
          {pending && (
            <>
              <Button
                variant='outline'
                size={28}
                disabled={submitting}
                onClick={() => onRespond(false)}
              >
                <Trans>Decline</Trans>
              </Button>
              <Button
                variant='primary'
                size={28}
                disabled={submitting}
                onClick={() => onRespond(true)}
              >
                <Trans>Confirm</Trans>
              </Button>
            </>
          )}
        </footer>
      )}
    </article>
  );
};

const KnowledgeWriteCard: React.FC<
  KnowledgeConfirmationCardProps & { writeInput: KnowledgeWriteInput }
> = ({ result, writeInput, pending, submitting, onRespond }) => {
  const written = result?.kind === 'knowledge_write_result';
  const cancelled = result?.kind === 'knowledge_write_cancelled';
  const authorizationRequired = result?.kind === 'knowledge_write_authorization_required';
  const error = result?.kind === 'knowledge_error';
  const deepLink = written ? result.deepLink : undefined;

  return (
    <article className='overflow-hidden rounded-[10px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'>
      <header className='flex items-start justify-between gap-3 border-b-[0.5px] border-border-clear-10-6-v2 px-3 py-2.5'>
        <div className='flex min-w-0 items-center gap-2.5'>
          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-black-clear-4-v2 text-brand-500'>
            <DocumentIcon size={15} />
          </span>
          <div className='min-w-0 truncate text-[13px] font-medium leading-5 text-black-clear-85-v2'>
            {writeInput?.title ?? <Trans>Knowledge document</Trans>}
          </div>
        </div>
        <span
          className={`flex shrink-0 items-center gap-1 pt-1 text-[11px] font-medium leading-4 ${
            written
              ? 'text-status-success-success-v2'
              : cancelled
                ? 'text-black-clear-45-v2'
                : error || authorizationRequired
                  ? 'text-status-error-error-v2'
                  : 'text-status-warning-warning-v2'
          }`}
        >
          {written && <CheckIcon size={13} />}
          <KnowledgeWriteStatusLabel result={result} pending={pending} />
        </span>
      </header>
      <div className='flex flex-col gap-2.5 p-3'>
        {writeInput?.body && (
          <pre className='m-0 max-h-[220px] overflow-auto whitespace-pre-wrap break-words rounded-[8px] bg-black-clear-2-v2 px-3 py-2.5 font-sans text-[13px] leading-5 text-black-clear-85-v2'>
            {writeInput.body}
          </pre>
        )}
        {(error || authorizationRequired || cancelled) && (
          <div
            className={`border-l-2 px-2.5 py-1.5 text-[12px] leading-5 ${
              cancelled
                ? 'border-black-clear-15-v2 text-black-clear-45-v2'
                : 'border-status-error-error-v2 text-status-error-error-v2'
            }`}
          >
            {cancelled ? (
              <Trans>The Knowledge document was not changed.</Trans>
            ) : authorizationRequired ? (
              <Trans>Connect your Feishu account to create and edit documents as yourself.</Trans>
            ) : (
              <Trans>Knowledge could not write this document. Please try again.</Trans>
            )}
          </div>
        )}
      </div>
      {(pending || written || authorizationRequired || deepLink) && (
        <footer className='flex flex-col gap-2 border-t-[0.5px] border-border-clear-10-6-v2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between'>
          <div className='min-w-0 text-[11px] leading-4 text-black-clear-45-v2'>
            {written ? (
              <span className='flex items-center gap-1.5 text-status-success-success-v2'>
                <CheckIcon size={13} className='shrink-0' />
                <span>
                  {result.state === 'draft' ? (
                    <>
                      <Trans>Saved to Knowledge draft</Trans> · <Trans>Not published</Trans>
                    </>
                  ) : (
                    <Trans>Saved to the source document</Trans>
                  )}
                </span>
              </span>
            ) : pending ? (
              <Trans>
                Verdent Knowledge saves a draft; Feishu writes as your connected Feishu user.
              </Trans>
            ) : null}
          </div>
          <div className='flex shrink-0 flex-wrap items-center gap-2'>
            {deepLink && (
              <button
                type='button'
                className='flex h-7 items-center gap-1 rounded-[6px] px-1.5 text-[12px] font-medium text-brand-500 transition-colors hover:bg-black-clear-4-v2 hover:text-brand-600'
                onClick={() => openKnowledge(deepLink)}
              >
                <Trans>Open in Knowledge</Trans>
                <ArrowRightIcon size={13} />
              </button>
            )}
            {authorizationRequired && (
              <Button
                variant='primary'
                size={28}
                onClick={() => void ipcService.file.openExternal(result.authorizationURL)}
              >
                <Trans>Connect Feishu</Trans>
              </Button>
            )}
            {pending && (
              <>
                <Button
                  variant='outline'
                  size={28}
                  disabled={submitting}
                  onClick={() => onRespond(false)}
                >
                  <Trans>Decline</Trans>
                </Button>
                <Button
                  variant='primary'
                  size={28}
                  disabled={submitting}
                  onClick={() => onRespond(true)}
                >
                  {writeInput?.operation === 'replace' ? (
                    <Trans>Replace document</Trans>
                  ) : (
                    <Trans>Create document</Trans>
                  )}
                </Button>
              </>
            )}
          </div>
        </footer>
      )}
    </article>
  );
};

const KnowledgeProposalCard: React.FC<
  KnowledgeConfirmationCardProps & { proposal: KnowledgeProposal }
> = ({ result, proposal, pending, submitting, onRespond }) => {
  const status =
    result?.kind === 'knowledge_apply_result' || result?.kind === 'knowledge_apply_cancelled'
      ? result.status
      : proposal?.status;
  const deepLink =
    result?.kind === 'knowledge_apply_result' ? result.deepLink : proposal?.deepLink;
  const conflict = result?.kind === 'knowledge_apply_result' && result.status === 'conflict';
  const accepted = result?.kind === 'knowledge_apply_result' && result.status === 'accepted';
  const cancelled = result?.kind === 'knowledge_apply_cancelled';
  const error = result?.kind === 'knowledge_error' ? result.message : undefined;
  const showFooter = pending || accepted || !!deepLink;
  const statusClass = knowledgeProposalStatusClass(
    accepted,
    cancelled,
    conflict,
    Boolean(error),
  );

  if (accepted) {
    return (
      <AcceptedKnowledgeResult
        deepLink={deepLink}
        pageTitle={proposal?.pageTitle}
        targetBlockId={proposal?.targetBlockId}
      />
    );
  }

  return (
    <article
      className='overflow-hidden rounded-[10px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'
      data-knowledge-block-id={proposal?.targetBlockId}
    >
      <header className='flex items-start justify-between gap-3 border-b-[0.5px] border-border-clear-10-6-v2 px-3 py-2.5'>
        <div className='flex min-w-0 items-center gap-2.5'>
          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-black-clear-4-v2 text-brand-500'>
            <DocumentIcon size={15} />
          </span>
          <div className='min-w-0 truncate text-[13px] font-medium leading-5 text-black-clear-85-v2'>
            {proposal?.pageTitle ?? <Trans>Knowledge document change</Trans>}
          </div>
        </div>
        <span
          className={`flex shrink-0 items-center gap-1 pt-1 text-[11px] font-medium leading-4 ${statusClass}`}
        >
          {accepted && <CheckIcon size={13} />}
          <KnowledgeProposalStatusLabel
            accepted={accepted}
            cancelled={cancelled}
            conflict={conflict}
            failed={Boolean(error)}
            status={status}
          />
        </span>
      </header>

      <div className='flex flex-col gap-2.5 p-3'>
        {proposal && (
          <DiffContent beforeText={proposal.beforeText} afterText={proposal.afterText} />
        )}
        {(conflict || error || cancelled) && (
          <div
            className={`border-l-2 px-2.5 py-1.5 text-[12px] leading-5 ${
              cancelled
                ? 'border-black-clear-15-v2 text-black-clear-45-v2'
                : 'border-status-error-error-v2 text-status-error-error-v2'
            }`}
          >
            {conflict ? (
              <Trans>
                The Knowledge content changed. Read it again and create a new suggestion.
              </Trans>
            ) : cancelled ? (
              <Trans>The suggestion was declined. The Knowledge draft was not changed.</Trans>
            ) : (
              <Trans>Knowledge could not complete this change. Please try again.</Trans>
            )}
          </div>
        )}
      </div>
      {showFooter && (
        <footer className='flex flex-col gap-2 border-t-[0.5px] border-border-clear-10-6-v2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between'>
          <div className='min-w-0 text-[11px] leading-4 text-black-clear-45-v2'>
            {accepted ? (
              <span className='flex items-center gap-1.5 text-status-success-success-v2'>
                <CheckIcon size={13} className='shrink-0' />
                <span>
                  <Trans>Saved to Knowledge draft</Trans> · <Trans>Not published</Trans>
                </span>
              </span>
            ) : pending ? (
              <Trans>This changes the draft only. It will not publish the page.</Trans>
            ) : status === 'open' ? (
              <Trans>This suggestion changes the draft only. It will not publish the page.</Trans>
            ) : null}
          </div>
          <div className='flex shrink-0 flex-wrap items-center gap-2'>
            {deepLink && (
              <button
                type='button'
                className='flex h-7 items-center gap-1 rounded-[6px] px-1.5 text-[12px] font-medium text-brand-500 transition-colors hover:bg-black-clear-4-v2 hover:text-brand-600'
                onClick={() => openKnowledge(deepLink, proposal?.pageTitle)}
              >
                <Trans>Open in Knowledge</Trans>
                <ArrowRightIcon size={13} />
              </button>
            )}
            {pending && (
              <>
                <Button
                  variant='outline'
                  size={28}
                  disabled={submitting}
                  onClick={() => onRespond(false)}
                >
                  <Trans>Decline</Trans>
                </Button>
                <Button
                  variant='primary'
                  size={28}
                  disabled={submitting}
                  onClick={() => onRespond(true)}
                >
                  <Trans>Apply to draft</Trans>
                </Button>
              </>
            )}
          </div>
        </footer>
      )}
    </article>
  );
};

const KnowledgeTool: React.FC<{ tool: AgentWorkingTreeToolCallMessage }> = observer(({ tool }) => {
  useLingui();
  const context = useContext(ChatMessageContext);
  const session = context?.session;
  const turn = useChatTurnItem();
  const [submitting, setSubmitting] = useState(false);
  const result = useMemo(() => parseKnowledgeToolResult(tool.toolResult), [tool.toolResult]);
  const applyInput = tool.toolInput as
    | { suggestionId?: string; pageId?: string; expectedDraftRevision?: number }
    | null;
  const writeInput = tool.toolInput as {
    operation?: 'create' | 'replace';
    title?: string;
    body?: string;
  } | null;
  const proposal = useMemo(
    () =>
      result?.kind === 'knowledge_proposal'
        ? result
        : findKnowledgeProposal(turn?.agentWorkingTree, applyInput?.suggestionId),
    [result, turn?.agentWorkingTree, applyInput?.suggestionId],
  );
  const pending =
    tool.toolName === 'knowledge_apply_edit' &&
    tool.userPendingStatus === 'pending' &&
    session?.lastTurn === turn;
  const writePending =
    tool.toolName === 'knowledge_write_document' &&
    tool.userPendingStatus === 'pending' &&
    session?.lastTurn === turn;
  const commandPending =
    tool.toolName === 'knowledge_execute_command' &&
    tool.userPendingStatus === 'pending' &&
    session?.lastTurn === turn;

  const respond = async (approved: boolean) => {
    if (!session || submitting) return;
    setSubmitting(true);
    try {
      const confirmationType = tool.toolName === 'knowledge_execute_command'
        ? 'knowledge_command'
        : tool.toolName === 'knowledge_write_document'
          ? 'knowledge_write'
          : 'knowledge_apply';
      await session.sendControlMessage('submit_user_confirmation', tool.id, {
        confirm_type: approved
          ? confirmationType
          : 'skip',
        option_id: approved
          ? confirmationType
          : 'skip',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (tool.toolName === 'knowledge_read_reference') {
    if (result?.kind !== 'knowledge_error') return null;
    return (
      <div className='flex items-center gap-2 rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-3 py-2 text-[12px] text-black-clear-65-v2'>
        <DocumentIcon size={15} className='shrink-0' />
        <span>
          {result?.kind === 'knowledge_error' ? (
            <Trans>Knowledge content unavailable</Trans>
          ) : (
            <Trans>Knowledge content read</Trans>
          )}
        </span>
      </div>
    );
  }

  if (tool.toolName === 'knowledge_command_capabilities') {
    const capabilities = result?.kind === 'knowledge_command_capabilities' ? result : undefined;
    if (!capabilities && result?.kind !== 'knowledge_error') return null;
    if (capabilities && (capabilities.provider !== 'feishu' || capabilities.authorized)) {
      return null;
    }
    return (
      <div className='flex items-center gap-2 rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-3 py-2 text-[12px] text-black-clear-65-v2'>
        <DocumentIcon size={15} className='shrink-0' />
        <span>
          {capabilities ? (
            capabilities.provider === 'feishu' && !capabilities.authorized ? (
              <Trans>Feishu Knowledge is configured but needs your authorization</Trans>
            ) : (
              <Trans>Knowledge action ready</Trans>
            )
          ) : (
            <Trans>Knowledge command discovery failed</Trans>
          )}
        </span>
      </div>
    );
  }

  if (tool.toolName === 'knowledge_execute_command') {
    return (
      <KnowledgeCommandCard
        result={result}
        pending={commandPending}
        submitting={submitting}
        onRespond={approved => void respond(approved)}
      />
    );
  }

  if (tool.toolName === 'knowledge_write_document') {
    return (
      <KnowledgeWriteCard
        result={result}
        writeInput={writeInput}
        pending={writePending}
        submitting={submitting}
        onRespond={approved => void respond(approved)}
      />
    );
  }
  return (
    <KnowledgeProposalCard
      result={result}
      proposal={proposal}
      pending={pending}
      submitting={submitting}
      onRespond={approved => void respond(approved)}
    />
  );
});

export default KnowledgeTool;
