import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ExitIcon, UsageIcon, UserIcon } from '@verdent/design/icons';
import { Popover, PopoverTrigger } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useState } from 'react';
import { enterpriseIdentityModel } from '../../../models/EnterpriseIdentityModel';
import { useProductCapabilities } from '../../../contexts/ProductCapabilitiesContext';
import { ipcService } from '../../../services/IPCService';
import { appViewModel } from '../../AppViewModel';
import { MenuDivider, MenuItem, MenuPopoverContent } from '../../common/PopoverMenu';
import { AppSettingButton } from '../../TabBar/AppSettingButton';
import { Feedback } from '../../TabBar/Feedback';
import type { WorkbenchModel } from '../WorkbenchModel';
import { logSidebarClick } from './logSidebar';

type QuotaSummary = Awaited<ReturnType<typeof ipcService.enterprise.quotaSummary>>;
type SidebarFooterPresentation = 'rail' | 'sidebar';

interface SidebarFooterProps {
  model: WorkbenchModel;
  presentation?: SidebarFooterPresentation;
}

function quotaRemainingPercentage(summary: QuotaSummary): number | null {
  const ratios = summary.models.flatMap(model => {
    const constraint =
      model.constraints.find(item => item.scope === model.limitingScope) ?? model.constraints[0];
    return constraint?.limit
      ? [Math.min(100, Math.max(0, (constraint.remaining / constraint.limit) * 100))]
      : [];
  });
  return ratios.length ? Math.min(...ratios) : null;
}

function formatRemainingPercentage(value: number | null, locale: string): string {
  if (value === null) return '—';
  if (value > 0 && value < 1) return t`<1% left`;
  const percentage = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
  return t`${percentage}% left`;
}

export const SidebarFooter = observer(function SidebarFooter({
  model,
  presentation = 'sidebar',
}: SidebarFooterProps) {
  const { i18n } = useLingui();
  const { hostedProductServices } = useProductCapabilities();
  const railPresentation = presentation === 'rail';
  const [activePopover, setActivePopover] = useState<'account' | 'feedback' | 'settings' | null>(
    null,
  );
  const displayName = enterpriseIdentityModel.displayName;
  const signedIn = enterpriseIdentityModel.signedIn;
  const initials = displayName.trim().slice(0, 2);
  const railInitial = displayName.trim().slice(0, 1);
  const email = enterpriseIdentityModel.state?.user?.email;
  const [remainingPercentage, setRemainingPercentage] = useState<number | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);

  const loadRemainingPercentage = useCallback(async () => {
    setUsageLoading(true);
    try {
      const summary = await ipcService.enterprise.quotaSummary();
      setRemainingPercentage(quotaRemainingPercentage(summary));
    } catch {
      setRemainingPercentage(null);
    } finally {
      setUsageLoading(false);
    }
  }, []);

  useEffect(() => {
    void enterpriseIdentityModel
      .load({ force: true, refreshSignedOut: true })
      .catch(() => undefined);
  }, []);

  const runAccountAction = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setActivePopover(null);
    } catch (error) {
      appViewModel.showErrorToast(t`Enterprise account action failed`, error);
    }
  };

  const accountEntry = (
    <button
      type='button'
      aria-label={signedIn ? t`Open account menu` : t`Sign in to Enterprise`}
      title={railPresentation ? (signedIn ? t`Account` : t`Sign in`) : undefined}
      onClick={
        signedIn
          ? undefined
          : () => {
              logSidebarClick({ target: 'enterprise_account' });
              void runAccountAction(() => enterpriseIdentityModel.login());
            }
      }
      className={`${
        railPresentation
          ? 'flex size-9 shrink-0 items-center justify-center rounded-[8px]'
          : 'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-[8px] px-1 text-left'
      } transition-colors hover:bg-background-deck-leftbutton-v2 disabled:cursor-not-allowed disabled:opacity-40 ${
        signedIn && activePopover === 'account' ? 'bg-background-deck-leftbutton-v2' : ''
      }`}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${
          railPresentation ? 'size-7 text-[12px]' : 'size-8 text-[10px]'
        } ${
          signedIn
            ? 'bg-black-clear-85-v2 text-background-deck-overlay-modal-v2'
            : 'bg-black-clear-4-v2 text-black-clear-65-v2'
        }`}
      >
        {signedIn && initials ? (
          <span>{railPresentation ? railInitial : initials}</span>
        ) : (
          <UserIcon className={railPresentation ? 'size-3.5' : 'size-4'} />
        )}
      </span>
      {railPresentation ? null : (
        <span className='min-w-0 flex-1 truncate text-[13px] font-medium leading-5 text-black-clear-85-v2'>
          {signedIn && displayName ? displayName : <Trans>Sign in</Trans>}
        </span>
      )}
    </button>
  );

  const accountControl = signedIn ? (
    <Popover
      placement={railPresentation ? 'right-end' : 'top-start'}
      offset={8}
      triggerScaleOnOpen={false}
      isOpen={activePopover === 'account'}
      onOpenChange={open => {
        if (open) {
          logSidebarClick({ target: 'enterprise_account' });
          void loadRemainingPercentage();
        }
        setActivePopover(open ? 'account' : null);
      }}
    >
      <PopoverTrigger>{accountEntry}</PopoverTrigger>
      <MenuPopoverContent className='w-[236px]'>
        <div className='flex min-w-0 items-center gap-2.5 px-2 py-1.5'>
          <span className='flex size-8 shrink-0 items-center justify-center rounded-full bg-black-clear-85-v2 text-[10px] font-semibold text-background-deck-overlay-modal-v2'>
            {initials ? <span>{initials}</span> : <UserIcon className='size-4' />}
          </span>
          <div className='min-w-0 flex-1'>
            <div className='truncate text-[12px] font-medium leading-[18px] text-black-clear-85-v2'>
              {displayName || <Trans>Enterprise account</Trans>}
            </div>
            <div className='truncate text-[10px] leading-4 text-black-clear-45-v2'>{email}</div>
          </div>
        </div>
        <MenuDivider />
        <MenuItem
          testId='enterprise-usage-menu-item'
          icon={<UsageIcon className='size-3.5' />}
          label={<Trans>Usage</Trans>}
          endContent={
            <span className='rounded-[6px] bg-black-clear-4-v2 px-1.5 py-px tabular-nums text-[10px] leading-4 text-black-clear-45-v2'>
              {usageLoading
                ? '…'
                : formatRemainingPercentage(remainingPercentage, i18n.locale)}
            </span>
          }
          onClick={() => {
            logSidebarClick({ target: 'enterprise_usage' });
            setActivePopover(null);
            model.openMain('usage-report', {});
          }}
        />
        <MenuDivider />
        <MenuItem
          icon={<ExitIcon className='size-3.5' />}
          label={<Trans>Sign out</Trans>}
          disabled={enterpriseIdentityModel.busy}
          onClick={() => void runAccountAction(() => enterpriseIdentityModel.logout())}
        />
      </MenuPopoverContent>
    </Popover>
  ) : (
    accountEntry
  );

  const settingsControl = (
    <AppSettingButton
      hideTooltipArrow
      tooltipPlacement={railPresentation ? 'right' : undefined}
      className={`${
        railPresentation
          ? '!size-10 rounded-[10px] [&_svg]:!size-[22px] [&_svg]:!text-black-clear-100-v2'
          : '!size-8 rounded-[8px]'
      } data-[hover=true]:bg-background-deck-leftbutton-v2`}
      isOpen={activePopover === 'settings'}
      onOpenChange={open => {
        logSidebarClick({ target: 'settings' });
        setActivePopover(open ? 'settings' : null);
      }}
    />
  );

  const feedbackControl = (
    <Feedback
      hideTooltipArrow
      tooltipPlacement={railPresentation ? 'right' : undefined}
      className={`${
        railPresentation
          ? '!size-10 rounded-[10px] [&_svg]:!size-[22px] [&_svg]:!text-black-clear-100-v2'
          : '!size-8 rounded-[8px]'
      } data-[hover=true]:bg-background-deck-leftbutton-v2`}
      popoverPlacement={railPresentation ? 'right-end' : 'bottom'}
      popoverOffset={8}
      popoverCrossOffset={railPresentation ? undefined : -48}
      isOpen={activePopover === 'feedback'}
      onOpenChange={open => {
        if (open) logSidebarClick({ target: 'feedback' });
        setActivePopover(open ? 'feedback' : null);
      }}
    />
  );

  if (railPresentation) {
    return (
      <div className='flex shrink-0 flex-col items-center gap-1 px-2 pb-3'>
        {settingsControl}
        {hostedProductServices && feedbackControl}
        {accountControl}
      </div>
    );
  }

  return (
    <div className='flex shrink-0 -translate-y-1 items-center gap-1 px-2 py-2'>
      {accountControl}
      <div className='ml-auto flex shrink-0 items-center gap-1'>
        {settingsControl}
        {hostedProductServices && feedbackControl}
      </div>
    </div>
  );
});
