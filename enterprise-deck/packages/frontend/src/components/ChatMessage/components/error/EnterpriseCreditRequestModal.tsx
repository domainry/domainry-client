import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { CreditsIcon, HintiLineIcon, WarnLineIcon } from '@verdent/design/icons';
import { Button, Input, Modal, Select, SelectItem, Textarea } from '@verdent/design/v2';
import { useEffect, useMemo, useState } from 'react';
import { toastController } from '@/components/Toast';
import { ipcService } from '../../../../services/IPCService';

const CREDIT_UNIT_SCALE = 1_000_000;

type QuotaSummary = Awaited<ReturnType<typeof ipcService.enterprise.quotaSummary>>;

interface CreditAccountOption {
  accountId: string;
  label: string;
  remainingCreditUnits: number;
}

function creditAccountOptions(
  summary: QuotaSummary,
  scopeLabels: Record<string, string>,
): CreditAccountOption[] {
  const accounts = new Map<string, {
    scope: string;
    modelNames: Set<string>;
    remainingCreditUnits: number;
  }>();
  for (const model of summary.models) {
    if (model.decision !== 'denied') continue;
    for (const constraint of model.constraints) {
      if (!constraint.accountId || constraint.remaining > 0) continue;
      const existing = accounts.get(constraint.accountId);
      if (existing) {
        existing.modelNames.add(model.displayName);
        existing.remainingCreditUnits = Math.min(
          existing.remainingCreditUnits,
          constraint.remaining,
        );
        continue;
      }
      accounts.set(constraint.accountId, {
        scope: constraint.scope,
        modelNames: new Set([model.displayName]),
        remainingCreditUnits: constraint.remaining,
      });
    }
  }
  return [...accounts.entries()].map(([accountId, account]) => ({
    accountId,
    label: `${scopeLabels[account.scope] ?? account.scope} · ${[...account.modelNames].join(', ')}`,
    remainingCreditUnits: account.remainingCreditUnits,
  }));
}

function parseCreditUnits(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const units = BigInt(whole) * BigInt(CREDIT_UNIT_SCALE)
    + BigInt(fraction.padEnd(6, '0'));
  if (units <= 0n || units > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(units);
}

function formatCredits(units: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(
    units / CREDIT_UNIT_SCALE,
  );
}

function localizedScopeLabels(): Record<string, string> {
  return {
    workspace: t`Enterprise`,
    organization: t`Organization`,
    role: t`Role`,
    user: t`Personal`,
  };
}

export function EnterpriseCreditRequestModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { i18n } = useLingui();
  const [summary, setSummary] = useState<QuotaSummary | null>(null);
  const [accountId, setAccountId] = useState('');
  const [credits, setCredits] = useState('10');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = useMemo(
    () =>
      summary
        ? creditAccountOptions(summary, localizedScopeLabels())
        : [],
    [summary, i18n.locale],
  );

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setSummary(null);
    setAccountId('');
    setCredits('10');
    setReason(t`Additional Credits are required to continue this model conversation.`);
    setError(null);
    setLoading(true);
    void ipcService.enterprise.quotaSummary()
      .then(value => {
        if (!active) return;
        const nextOptions = creditAccountOptions(value, localizedScopeLabels());
        setSummary(value);
        setAccountId(nextOptions[0]?.accountId ?? '');
      })
      .catch(cause => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : t`Unable to load Enterprise quota.`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const submit = async () => {
    const requestedCreditUnits = parseCreditUnits(credits);
    if (!accountId) {
      setError(t`No exhausted quota account is available for a credit request.`);
      return;
    }
    if (!requestedCreditUnits) {
      setError(t`Enter a positive Credits amount with at most six decimal places.`);
      return;
    }
    if (!reason.trim()) {
      setError(t`Explain why additional Credits are needed.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await ipcService.enterprise.submitCreditRequest({
        accountId,
        requestedCreditUnits,
        reason: reason.trim(),
      });
      toastController.success({
        title: t`Credits request submitted`,
        description: t`The request is waiting for the configured Enterprise approval flow.`,
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Unable to submit the Credits request.`);
    } finally {
      setSubmitting(false);
    }
  };

  const selected = options.find(option => option.accountId === accountId);
  const availableCredits = selected
    ? formatCredits(selected.remainingCreditUnits, i18n.locale)
    : '—';
  const footerContent = (
    <div className='flex w-full justify-end gap-2'>
      <Button variant='secondary' size={32} onPress={onClose} isDisabled={submitting}>
        <Trans>Cancel</Trans>
      </Button>
      <Button
        variant='brand'
        size={32}
        onPress={() => void submit()}
        isLoading={submitting}
        isDisabled={loading || submitting || options.length === 0}
      >
        <Trans>Submit request</Trans>
      </Button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      isDismissable={!submitting}
      isKeyboardDismissDisabled={submitting}
      showCloseButton
      header={<Trans>Request additional Credits</Trans>}
      footerContent={footerContent}
      className='w-[520px] max-w-[calc(100vw-32px)]'
      classNames={{
        base: 'border-[0.5px] border-black-clear-10-v2 shadow-[0_16px_48px_rgba(0,0,0,0.14)]',
        body: 'min-h-0 max-h-none overflow-visible pt-2',
        footer: 'pt-4',
        wrapper: 'items-center justify-center',
      }}
    >
      <div className='flex flex-col gap-3.5'>
        <div className='flex items-start gap-2 text-[13px] leading-5 text-black-clear-55-v2'>
          <HintiLineIcon className='mt-0.5 size-4 shrink-0 text-black-clear-45-v2' />
          <p className='m-0'>
            <Trans>
              Enterprise Credits are exhausted. This request will follow the approval nodes
              configured by your administrator.
            </Trans>
          </p>
        </div>
        {options.length > 1 ? (
          <Select
            aria-label={t`Quota account`}
            label={t`Quota account`}
            description={
              selected ? t`Available Credits: ${availableCredits}` : undefined
            }
            selectedKeys={accountId ? [accountId] : []}
            onSelectionChange={keys => {
              const next = Array.from(keys)[0];
              setAccountId(typeof next === 'string' ? next : '');
            }}
          >
            {options.map(option => <SelectItem key={option.accountId}>{option.label}</SelectItem>)}
          </Select>
        ) : selected ? (
          <div className='flex items-center gap-2.5 rounded-[8px] border border-border-clear-10-6-v2 bg-black-clear-2-v2 px-3 py-2.5'>
            <span className='flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-black-clear-4-v2 text-black-clear-65-v2'>
              <CreditsIcon className='size-4' />
            </span>
            <div className='min-w-0 flex-1'>
              <div className='truncate text-[13px] font-medium leading-5 text-black-clear-85-v2'>
                {selected.label}
              </div>
              <div className='text-[12px] leading-[18px] text-black-clear-45-v2'>
                {t`Available Credits: ${availableCredits}`}
              </div>
            </div>
          </div>
        ) : null}
        <Input
          type='number'
          min='0.000001'
          step='0.000001'
          label={t`Requested Credits`}
          value={credits}
          isDisabled={loading || submitting || options.length === 0}
          onValueChange={setCredits}
        />
        <Textarea
          label={t`Reason`}
          value={reason}
          minRows={3}
          maxLength={500}
          isDisabled={loading || submitting || options.length === 0}
          onValueChange={setReason}
        />
        {loading ? (
          <div className='flex items-center gap-2 text-[12px] leading-[18px] text-black-clear-45-v2'>
            <span className='size-1.5 animate-pulse rounded-full bg-black-clear-25-v2' />
            <Trans>Loading quota accounts…</Trans>
          </div>
        ) : null}
        {!loading && options.length === 0 && !error ? (
          <div className='flex items-start gap-2 rounded-[8px] border border-message-warning-border-v2 bg-message-warning-background-v2 px-3 py-2 text-[12px] leading-[18px] text-black-clear-65-v2'>
            <WarnLineIcon className='mt-px size-4 shrink-0 text-status-warning-warning-v2' />
            <span><Trans>No exhausted quota account is available for a credit request.</Trans></span>
          </div>
        ) : null}
        {error ? (
          <div
            className='flex items-start gap-2 rounded-[8px] border border-message-error-border-v2 bg-message-error-background-v2 px-3 py-2 text-[12px] leading-[18px] text-black-clear-65-v2'
            role='alert'
          >
            <WarnLineIcon className='mt-px size-4 shrink-0 text-status-error-error-v2' />
            <span>{error}</span>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
