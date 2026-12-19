import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Popover, PopoverTrigger } from '@verdent/design';
import { DocumentIcon, IncreaseIcon, Website3Icon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { MenuItem, MenuPopoverContent } from '../../../../Sidebar/MenuItem';
import type { ExtensionRouteKind } from '../../../types';
import type { WorkbenchModel } from '../../../WorkbenchModel';
import { NEW_BROWSER_HINT, NEW_FILES_HINT } from './extensionShortcutHints';

type AddableExtensionKind = Extract<ExtensionRouteKind, 'extension-editor' | 'extension-browser'>;

interface AddableTabDefinition {
  kind: AddableExtensionKind;
  icon: ReactNode;
  label: string;
  endContent?: ReactNode;
  payload?: Record<string, unknown>;
}

interface ExtensionAddTabButtonProps {
  model: WorkbenchModel;
}

/**
 * 新建详情 Tab 的「+」按钮 + 弹出菜单。
 * 复用于 ExtensionTabBar（已打开 Tab 时）与 launcher 空白态标题栏。
 */
export const ExtensionAddTabButton = observer(({ model }: ExtensionAddTabButtonProps) => {
  useLingui();
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const activeMainRoute = model.activeMainRoute;

  const openDetailFromMenu = (definition: AddableTabDefinition) => {
    model.openDetail(definition.kind, definition.payload ?? {});
    setAddMenuOpen(false);
  };

  // 已经在 tab 上打开的项不再出现在下拉里。
  const openKinds = new Set(model.extensionDetailTabs.map(tab => tab.kind));
  const isOpen = (kind: AddableExtensionKind) => {
    if (kind !== 'extension-editor') return openKinds.has(kind);
    return model.extensionDetailTabs.some(
      tab => tab.kind === kind && tab.payload?.editorMode !== 'subagent',
    );
  };
  const tabDefinitions: AddableTabDefinition[] = [
    {
      kind: 'extension-browser',
      icon: <Website3Icon size={16} />,
      label: t`Browser`,
      endContent: <span className='text-[12px] text-black-clear-45-v2'>{NEW_BROWSER_HINT}</span>,
    },
    {
      kind: 'extension-editor',
      icon: <DocumentIcon size={16} />,
      label: t`Files`,
      payload: { editorMode: 'files' },
      endContent: <span className='text-[12px] text-black-clear-45-v2'>{NEW_FILES_HINT}</span>,
    },
  ];
  const addableTabs = tabDefinitions.filter(definition => !isOpen(definition.kind));
  const hasAddableTab = addableTabs.length > 0;

  return (
    <Popover
      isOpen={hasAddableTab && addMenuOpen}
      onOpenChange={open => setAddMenuOpen(hasAddableTab && open)}
      triggerScaleOnOpen={false}
    >
      <PopoverTrigger>
        <button
          type='button'
          disabled={!hasAddableTab}
          className='flex size-8 shrink-0 items-center justify-center rounded-[8px] text-black-clear-65-v2 transition-colors enabled:hover:bg-background-deck-leftbutton-v2 enabled:hover:text-black-clear-85-v2 disabled:cursor-default disabled:opacity-35'
          aria-label={t`New tab`}
        >
          <IncreaseIcon size={16} />
        </button>
      </PopoverTrigger>
      <MenuPopoverContent>
        {addableTabs.map(definition => (
          <MenuItem
            key={definition.kind}
            icon={definition.icon}
            label={definition.label}
            endContent={definition.endContent}
            onClick={() => openDetailFromMenu(definition)}
          />
        ))}
      </MenuPopoverContent>
    </Popover>
  );
});
