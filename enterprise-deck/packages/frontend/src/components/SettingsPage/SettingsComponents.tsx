import { cn, OverlayScroll } from '@verdent/design';
import { BackSideIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { PropsWithChildren, ReactNode } from 'react';
import './SettingsComponents.css';

export const SettingsBody = ({
  children,
  className,
}: PropsWithChildren<{ className?: string }>) => {
  return <div className={cn('settings-layout h-full flex justify-center', className)}>{children}</div>;
};

export interface SettingsSidebarProps {
  title: ReactNode;
  description?: ReactNode;
  className?: string;
  collapseOnNarrow?: boolean;
}

export const SettingsSidebar = ({
  children,
  title,
  description,
  className,
  collapseOnNarrow = false,
}: PropsWithChildren<SettingsSidebarProps>) => {
  return (
    <div
      className={cn(
        // deck-nav-background-overlay token color: light at 65% alpha, dark fully opaque (no blur).
        // No own radius: outer modal card (rounded + overflow-hidden) clips the corners.
        'settings-sidebar flex-none flex flex-col w-[216px] bg-[rgba(225,227,234,0.65)] dark:bg-[rgb(22,23,24)] pt-6 pb-4',
        collapseOnNarrow && 'settings-sidebar--collapsible',
        className,
      )}
    >
      <div className='settings-sidebar-title mb-4 px-[20px] flex-none'>
        <div className='text-[20px] font-semibold leading-[30px] text-black-clear-85-v2'>
          {title}
        </div>
        {description && (
          <div className='mt-0.5 text-[12px] leading-[18px] text-black-clear-35-v2'>
            {description}
          </div>
        )}
      </div>
      <OverlayScroll
        mode='thin'
        options={{ overflow: { y: 'scroll', x: 'hidden' } }}
        className='settings-sidebar-scroll space-y-1 flex-auto overflow-y-auto'
      >
        {children}
      </OverlayScroll>
    </div>
  );
};

export const SettingsNavGroupTitle = ({
  children,
  className,
}: PropsWithChildren<{ className?: string }>) => {
  return (
    <div
      className={cn(
        'settings-sidebar-group-title flex items-center h-[34px] px-2 text-[12px] leading-[18px] text-black-clear-35-v2',
        className,
      )}
    >
      {children}
    </div>
  );
};

export interface SettingsTabItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  icon?: ReactNode;
  label: string;
}

export const SettingsTabItem = ({
  active,
  icon,
  label,
  className,
  ...props
}: SettingsTabItemProps) => {
  return (
    <button
      className={cn(
        'settings-sidebar-tab flex h-8 w-full items-center gap-2 rounded-[8px] px-2 py-[5px] text-black-clear-85-v2',
        active ? 'bg-black-clear-4-v2' : 'hover:bg-black-clear-4-v2',
        className,
      )}
      aria-label={label}
      title={label}
      {...props}
    >
      <span className='settings-sidebar-tab-icon flex-none'>{icon}</span>
      <span className='settings-sidebar-tab-label text-[14px] leading-[22px] text-black-clear-85-v2'>
        {label}
      </span>
    </button>
  );
};

export interface SettingsHeaderProps {
  title: string;
  description?: string | ReactNode;
  className?: string;
}

export const SettingsHeader = ({ title, description, className }: SettingsHeaderProps) => {
  return (
    <div
      className={cn('settings-responsive-header min-w-0 flex-none px-10 pt-6 pb-0', className)}
    >
      <div className='pb-3'>
        <h3 className='text-[20px] font-semibold leading-[30px] text-black-clear-85-v2'>{title}</h3>
        {description && (
          <p className='mt-0.5 text-[12px] leading-[18px] text-black-clear-35-v2'>{description}</p>
        )}
      </div>
    </div>
  );
};

export interface SettingsDetailHeaderProps {
  title: ReactNode;
  backLabel: string;
  onBack: () => void;
  trailing?: ReactNode;
  className?: string;
}

/** Shared compact header for nested settings detail views. */
export const SettingsDetailHeader = ({
  title,
  backLabel,
  onBack,
  trailing,
  className,
}: SettingsDetailHeaderProps) => {
  return (
    <div className={cn('flex items-center justify-between pb-3', className)}>
      <div className='flex min-w-0 items-center gap-0.5'>
        <IconButton
          icon={<BackSideIcon size={18} />}
          size={24}
          aria-label={backLabel}
          className='-ml-1 !size-[26px] shrink-0 !rounded-[7px] text-black-clear-65-v2'
          onPress={onBack}
        />
        <h2 className='min-w-0 truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
          {title}
        </h2>
      </div>
      {trailing && <div className='ml-3 shrink-0'>{trailing}</div>}
    </div>
  );
};

export const SettingsContent = ({
  children,
  className,
  noScroll,
}: PropsWithChildren<{ className?: string; noScroll?: boolean }>) => {
  if (noScroll) {
    return (
      <div
        className={cn(
          'settings-responsive-content min-w-0 flex-1 px-10 pt-5 pb-3 overflow-hidden relative',
          className,
        )}
      >
        {children}
      </div>
    );
  }

  return (
    <OverlayScroll
      mode='thin'
      options={{ overflow: { y: 'scroll', x: 'hidden' } }}
      className={cn(
        'settings-responsive-content min-w-0 flex-1 px-10 pt-5 pb-3 overflow-y-auto relative',
        className,
      )}
      data-settings-content-scroll
    >
      {children}
    </OverlayScroll>
  );
};

/** Module block: 14px semibold group title + content, per settings redesign. */
export const SettingsGroup = ({
  title,
  children,
  className,
}: PropsWithChildren<{ title: ReactNode; className?: string }>) => {
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      <h3 className='px-0.5 text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
        {title}
      </h3>
      {children}
    </div>
  );
};

/** White card container with hairline border, per settings redesign. */
export const SettingsCard = ({
  children,
  className,
}: PropsWithChildren<{ className?: string }>) => {
  return (
    <div
      className={cn(
        'settings-card flex flex-col gap-4 rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2 px-5 pt-4 pb-5',
        className,
      )}
    >
      {children}
    </div>
  );
};

export const SettingsCardDivider = ({ className }: { className?: string }) => {
  return <div className={cn('border-t-[0.5px] border-black-clear-8-v2', className)} />;
};

/* ------------------------------------------------------------------ */
/* Shared control styles for the settings redesign (single source).    */
/* Keep in sync with GeneralSection visual spec.                        */
/* ------------------------------------------------------------------ */

/** v2 Input classNames: settings only owns sizing, spacing, and typography. */
export const settingsInputClassNames = {
  input:
    'w-full font-normal bg-transparent placeholder:text-black-clear-25-v2 group-data-[has-value=true]:text-black-clear-85-v2 focus:outline-none !text-[14px] !leading-[22px]',
  inputWrapper:
    'relative w-full inline-flex tap-highlight-transparent flex-row items-center px-3 gap-3 h-9 min-h-9 transition-background !duration-150 focus:outline-none focus-within:outline-none !rounded-[8px]',
};

/** v2 Input classNames for compact settings toolbar search boxes. */
export const settingsSearchInputClassNames = {
  inputWrapper: '!h-8 !min-h-8 !rounded-[8px]',
  input: 'text-[14px] leading-[22px]',
};

/** Shared responsive width for settings tab groups. */
export const settingsCatalogTabsClassName =
  'w-[272px] min-w-[240px] max-w-full shrink';

/** v2 Textarea classNames: settings only owns layout and typography. */
export const settingsTextareaClassNames = {
  input:
    'w-full font-normal bg-transparent placeholder:text-black-clear-25-v2 group-data-[has-value=true]:text-black-clear-85-v2 resize-none font-mono focus:outline-none text-[13px] leading-5',
  inputWrapper:
    'relative w-full inline-flex tap-highlight-transparent flex-row items-center px-3 py-2 gap-3 !h-auto transition-background !duration-150 focus:outline-none focus-within:outline-none !rounded-[8px]',
};

/** v2 Select classNames (pair with settingsSelectPopoverProps / settingsSelectListboxProps). */
export const settingsSelectClassNames = {
  trigger: 'px-3',
  value: 'font-normal text-[14px]',
  popoverContent:
    'select-popover-fit min-w-[244px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]',
};

/** Right-align popover to trigger and let content decide its own width. */
export const settingsSelectPopoverProps = {
  placement: 'bottom-end',
  className: '!w-auto',
} as const;

export const settingsSelectListboxProps = {
  classNames: { list: 'gap-[2px]' },
  itemClasses: {
    base: 'h-[30px] rounded-[8px] px-[6px] py-[3px] whitespace-nowrap data-[hover=true]:!bg-black-clear-4-v2 data-[selectable=true]:focus:!bg-black-clear-4-v2 data-[selected=true]:!bg-black-clear-4-v2',
    title: 'font-normal text-[14px] leading-[22px] whitespace-nowrap',
  },
};

/** Bordered secondary button used across settings cards. */
export const settingsOutlineButtonClass =
  '!h-9 !min-h-9 !px-4 !rounded-[8px] !border !border-black-clear-8-v2 !bg-transparent data-[hover=true]:!bg-black-clear-4-v2 !text-[14px] !font-normal text-black-clear-85-v2';

/** Card row: left label/description column + right control. */
export const SettingsCardRow = ({
  label,
  description,
  children,
  className,
}: PropsWithChildren<{ label: ReactNode; description?: ReactNode; className?: string }>) => {
  return (
    <div className={cn('settings-card-row flex items-center gap-2.5', className)}>
      <div className='flex min-w-0 flex-1 flex-col justify-center gap-0.5'>
        <div className='text-[14px] leading-[22px] text-black-clear-85-v2'>{label}</div>
        {description && (
          <div className='text-[12px] leading-[18px] text-black-clear-45-v2'>{description}</div>
        )}
      </div>
      <div className='settings-card-row-control min-w-0 flex-none'>{children}</div>
    </div>
  );
};
