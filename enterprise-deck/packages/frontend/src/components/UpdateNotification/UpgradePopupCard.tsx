import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Spinner } from '@verdent/design';
import * as VerdentIcons from '@verdent/design/icons';
import { RocketIcon } from '@verdent/design/icons';
import { getUpgradePopupCoverImage } from '@verdent/shared/functions';
import type {
  UpgradePopupConfig,
  UpgradePopupLocalizedText,
  UpgradePopupLocale,
} from '@verdent/shared';
import clsx from 'clsx';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import upgradePopupCover from '../../assets/upgrade-popup-cover.png';
import { useTheme } from '../ThemeContext';

interface UpgradePopupCardProps {
  config: UpgradePopupConfig;
  installing: boolean;
  onLater: () => void;
  onInstallNow: () => void;
  className?: string;
}

function resolveUpgradePopupVariant(config: UpgradePopupConfig) {
  if (config.type === 'major') {
    return getUpgradePopupCoverImage(config, false) ? 'major-cover' : 'major-no-cover';
  }
  return config.description ? 'minor-with-body' : 'minor-no-body';
}

function resolveLocalizedText(text: UpgradePopupLocalizedText, locale: string): string {
  const localeKey = locale as UpgradePopupLocale;
  return text[localeKey] ?? text.en;
}

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

const ICON_COMPONENTS_BY_NAME = VerdentIcons as Record<string, IconComponent>;

function getIconComponent(icon?: string): IconComponent | null {
  if (!icon) {
    return null;
  }

  return ICON_COMPONENTS_BY_NAME[icon] ?? null;
}

function FeatureIcon({ icon, className }: { icon?: string; className?: string }) {
  if (!icon) return null;

  if (/^https?:\/\//i.test(icon)) {
    return <img src={icon} alt='' className='size-3 object-contain' />;
  }

  const IconComponent = getIconComponent(icon);

  if (!IconComponent) {
    return <RocketIcon size={12} className={clsx('size-3 text-black-clear-45-v2', className)} />;
  }

  return <IconComponent size={12} className={clsx('size-3 text-black-clear-65-v2', className)} />;
}

function FeatureRow({ icon, text }: { icon?: string; text: string }) {
  return (
    <div className='flex w-full items-start gap-2'>
      {icon && (
        <div className='flex h-4 w-4 shrink-0 items-center justify-center'>
          <FeatureIcon icon={icon} />
        </div>
      )}
      <p className='w-full text-[11px] font-normal leading-[16px] text-black-clear-65-v2'>{text}</p>
    </div>
  );
}

function UpgradeCover({ title }: { title: string }) {
  return (
    <div className='relative h-[106px] w-[calc(100%_+_24px)] -mx-3 overflow-hidden rounded-t-[12px] bg-black-clear-4-v2'>
      <img src={upgradePopupCover} alt={title} className='h-full w-full object-cover' />
    </div>
  );
}

function ActionButtons({
  installing,
  onLater,
  onInstallNow,
}: {
  installing: boolean;
  onLater: () => void;
  onInstallNow: () => void;
}) {
  useLingui();

  return (
    <div className='flex w-full items-center justify-end gap-2'>
      <button
        type='button'
        className='flex h-6 shrink-0 min-w-[48px] items-center justify-center whitespace-nowrap rounded-[6px] bg-black-clear-6-v2 px-3 py-[3px] text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 disabled:cursor-wait disabled:opacity-50'
        disabled={installing}
        onClick={onLater}
      >
       {t`Later`}
      </button>
      <button
        type='button'
        className='flex h-6 flex-1 min-w-[48px] items-center justify-center gap-1 whitespace-nowrap rounded-[6px] bg-status-success-success-v2 px-3 py-[3px] text-[12px] font-semibold leading-[18px] text-white disabled:cursor-wait disabled:opacity-70'
        disabled={installing}
        aria-busy={installing}
        onClick={onInstallNow}
      >
        {installing && (
          <Spinner size='sm' color='white' classNames={{ wrapper: 'h-3 w-3' }} />
        )}
        {t`Install now`}
      </button>
    </div>
  );
}

function MinorTitleRow({ title }: { title: string }) {
  return (
    <div className='flex items-start gap-2 w-full'>
      <div className='flex items-center py-[3px] shrink-0'>
        <RocketIcon size={14} className='text-black-clear-85-v2' />
      </div>
      <p className='text-[13px] leading-[20px] font-medium text-black-clear-85-v2'>{title}</p>
    </div>
  );
}

function Divider() {
  return <div className='h-px w-[calc(100%_+_24px)] bg-black-clear-10-v2 -mx-3' />;
}

function Wrapper({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={clsx(
        'flex w-[220px] flex-col overflow-hidden rounded-[12px] border border-black-clear-10-v2 bg-background-deck-overlay-modal-v2',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function UpgradePopupCard({
  config,
  installing,
  onLater,
  onInstallNow,
  className,
}: UpgradePopupCardProps) {
  const { i18n } = useLingui();
  const { theme } = useTheme();

  if (config.type === 'major') {
    const isDark = theme === 'dark';
    const coverImage = getUpgradePopupCoverImage(config, isDark);
    const variant = resolveUpgradePopupVariant(config);
    const withCover = variant === 'major-cover';
    const localizedTitle = resolveLocalizedText(config.title, i18n.locale);

    return (
      <Wrapper className={clsx('gap-3 px-3 pb-3', className)}>
        {withCover && coverImage && <UpgradeCover title={localizedTitle} />}
        <div className='flex w-full flex-col gap-2 py-1'>
          <p className='text-[14px] font-semibold leading-[22px] text-black-clear-100-v2'>
            {localizedTitle}
          </p>
          <div className='flex w-full flex-col gap-1'>
            {config.features.map((feature, index) => (
              <FeatureRow
                key={`${feature.icon ?? 'default'}-${index}`}
                icon={feature.icon}
                text={resolveLocalizedText(feature.text, i18n.locale)}
              />
            ))}
          </div>
        </div>
        <Divider />
        <ActionButtons
          installing={installing}
          onLater={onLater}
          onInstallNow={onInstallNow}
        />
      </Wrapper>
    );
  }

  if (config.description) {
    return (
      <Wrapper className={clsx('px-3 pt-3 pb-2 rounded-[12px]', className)}>
        <div className='w-full flex flex-col gap-3'>
          <div className='w-full flex flex-col gap-1'>
            <MinorTitleRow title={resolveLocalizedText(config.title, i18n.locale)} />
            <div className='pl-[22px]'>
              <p className='text-[11px] leading-[16px] font-normal text-black-clear-65-v2'>
                {resolveLocalizedText(config.description, i18n.locale)}
              </p>
            </div>
          </div>
          <div className='w-full flex flex-col gap-2 items-end'>
            <Divider />
            <ActionButtons
              installing={installing}
              onLater={onLater}
              onInstallNow={onInstallNow}
            />
          </div>
        </div>
      </Wrapper>
    );
  }

  return (
    <Wrapper className={clsx('p-3 rounded-[12px]', className)}>
      <div className='w-full flex flex-col gap-[10px] items-end'>
        <MinorTitleRow title={resolveLocalizedText(config.title, i18n.locale)} />
        <ActionButtons
          installing={installing}
          onLater={onLater}
          onInstallNow={onInstallNow}
        />
      </div>
    </Wrapper>
  );
}
