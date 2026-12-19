import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { RightFillIcon, SquareEnlargeIcon, SquareShrinkIcon } from '@verdent/design/icons';
import { IconButton, ShortcutTooltipContent } from '@verdent/design/v2';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';

import { appController } from '../../models/AppController';
import { isWindows } from '../../utils/platform';
import { WindowsControls } from '../TabBar/WindowsControls';
import { isDetailPanelAvailableForMainRoute } from './detailRouteAvailability';
import { useWorkbenchLayoutTransition } from './WorkbenchLayoutTransition';
import type { WorkbenchModel } from './WorkbenchModel';

interface DetailControlsProps {
  model: WorkbenchModel;
}

/**
 * Detail 面板控制按钮：展开/折叠。
 * split 模式由 Workbench 稳定承载，避免布局过渡替换当前指针目标。
 */
export const DetailControls = observer(function DetailControls({ model }: DetailControlsProps) {
  useLingui();
  const runLayoutTransition = useWorkbenchLayoutTransition();
  if (!isDetailPanelAvailableForMainRoute(model.activeMainRoute)) return null;
  const open = model.isDetailOpen;
  const detailLabel = open ? t`Collapse detail` : t`Expand detail`;
  const detailShortcut = appController.shortcut.format('workbench.detailPanel.toggle');
  const detailAriaLabel = detailShortcut
    ? `${detailLabel} (${detailShortcut})`
    : detailLabel;

  return (
    <div
      className='flex items-center gap-1'
      style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
    >
      {model.canFullscreenDetail ? (
        <IconButton
          icon={
            model.isDetailFullscreen ? (
              <SquareShrinkIcon size={16} />
            ) : (
              <SquareEnlargeIcon size={16} />
            )
          }
          className='!size-8 rounded-[8px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2'
          tooltip={model.isDetailFullscreen ? t`Exit fullscreen` : t`Fullscreen`}
          placement='bottom-end'
          onClick={() => model.toggleDetailFullscreen()}
        />
      ) : null}
      <IconButton
        icon={<RightFillIcon />}
        className={
          model.activeMainRoute.kind === 'manager-session' ||
          model.activeMainRoute.kind === 'project-task' ||
          model.activeMainRoute.kind === 'new-task'
            ? '!size-8 rounded-[8px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2'
            : 'rounded-[6px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2'
        }
        aria-label={detailAriaLabel}
        tooltip={
          <ShortcutTooltipContent label={detailLabel} shortcut={detailShortcut} />
        }
        placement='bottom-end'
        onClick={() => {
          if (model.splitPanel.mode === 'stack') {
            model.toggleDetail();
            return;
          }
          runLayoutTransition(() => model.toggleDetail());
        }}
      />
    </div>
  );
});

export const WorkbenchTitleBarControls = observer(function WorkbenchTitleBarControls({
  model,
}: DetailControlsProps) {
  if (model.splitPanel.mode === 'stack') return null;

  const detailOpen = model.isDetailOpen;
  const usesLargeTitleBar =
    model.activeMainRoute.kind === 'manager-session' ||
    model.activeMainRoute.kind === 'project-task' ||
    model.activeMainRoute.kind === 'new-task';
  const detailKind = model.activeDetailRoute?.kind;
  const usesExtensionTabBar =
    detailOpen && detailKind?.startsWith('extension-') && detailKind !== 'extension-launcher';

  return (
    <div
      className={clsx(
        'absolute top-0 right-2 z-[70] flex items-center',
        detailOpen && (usesExtensionTabBar ? 'pr-2' : 'pr-3'),
      )}
      style={{ height: detailOpen ? 48 : 44 }}
    >
      <div
        className={clsx(
          'flex h-full shrink-0 items-center',
          !detailOpen &&
            (usesLargeTitleBar ? 'w-12 pl-1 pr-3' : 'w-10 justify-center pr-[12px]'),
        )}
      >
        <DetailControls model={model} />
      </div>
      {isWindows() ? (
        <div className={detailOpen ? undefined : 'pr-2'}>
          <WindowsControls />
        </div>
      ) : null}
    </div>
  );
});

export const WorkbenchTitleBarControlsSpacer = observer(function WorkbenchTitleBarControlsSpacer({
  model,
}: DetailControlsProps) {
  if (model.splitPanel.mode === 'stack') return null;

  const detailControlsWidth = model.canFullscreenDetail ? 68 : 32;
  const windowsControlsWidth = isWindows() ? 104 : 0;
  return (
    <div
      aria-hidden='true'
      className='h-8 shrink-0'
      style={{ width: detailControlsWidth + windowsControlsWidth }}
    />
  );
});
