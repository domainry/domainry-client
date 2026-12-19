import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn } from '@verdent/design';
import { DocumentIcon, Website3Icon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { projectRefFromMainRoute } from '../../../projectRouteRef';
import type { DetailRouteKind, DetailRouteView } from '../../../types';
import { NEW_BROWSER_HINT, NEW_FILES_HINT } from './extensionShortcutHints';

interface LauncherItem {
  id: string;
  kind: DetailRouteKind;
  icon: ReactNode;
  title: string;
  description: string;
  shortcut?: string;
  payload?: Record<string, unknown>;
}

export const ExtensionLauncherView: DetailRouteView<'extension-launcher'> = observer(
  ({ model }) => {
    useLingui();

    const activeMainRoute = model.activeMainRoute;
    const activeProjectRef = projectRefFromMainRoute(activeMainRoute);
    const activeProjectEntryId = activeProjectRef
      ? `${activeProjectRef.source}-${activeProjectRef.projectId}`
      : 'none';

    const openItem = (item: LauncherItem) => {
      model.openDetail(item.kind, item.payload ?? {});
    };

    const items: LauncherItem[] = [
      {
        id: 'extension-browser',
        kind: 'extension-browser',
        icon: <Website3Icon size={24} />,
        title: t`Browser`,
        description: t`Browse the web and preview your app.`,
        shortcut: NEW_BROWSER_HINT,
      },
      {
        id: 'extension-editor',
        kind: 'extension-editor',
        icon: <DocumentIcon size={24} />,
        title: t`Files`,
        description: t`View and edit your project files.`,
        shortcut: NEW_FILES_HINT,
      },
    ];

    return (
      <div className='flex size-full items-center justify-center bg-background-manager-background-v2 px-[12px]'>
        <div className='grid w-full max-w-[432px] grid-cols-2 gap-[12px]'>
          {items.map(item => (
            <button
              key={item.id}
              data-testid={`extension-launcher-entry-${item.id}`}
              type='button'
              onClick={() => openItem(item)}
              className={cn(
                'flex h-[126px] min-w-0 flex-col items-center justify-center gap-[4px] rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 p-[20px] text-center dark:border-white/[0.06]',
                'transition-[background-color,box-shadow,transform] duration-150 ease-out',
                'hover:bg-background-deck-home-modal-hover-v2 hover:shadow-[0px_4px_16px_0px_rgba(0,0,0,0.03)]',
                'motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.99] active:bg-black-clear-6-v2',
              )}
            >
              <span className='flex size-6 shrink-0 items-center justify-center text-black-clear-100-v2'>
                {item.icon}
              </span>
              <span className='flex w-full min-w-0 flex-col items-center'>
                <span className='w-full truncate text-[14px] font-normal leading-[22px] text-black-clear-85-v2'>
                  {item.title}
                </span>
                <span className='block w-full whitespace-normal break-words text-[12px] leading-[18px] text-black-clear-45-v2'>
                  {item.description}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  },
);
