import { Trans } from '@lingui/react/macro';
import { useLingui } from '@lingui/react';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';

import {
  TaskflowBlankState,
  TaskflowRenderHost,
  taskflowRenderStore,
} from '../../../../../../verdent-json-render/taskflow';
import { logManagerPanelDisplay } from '../../../../../HomePage/logHome';
import type { DetailRouteView } from '../../../../types';
import { NewStyleCard } from './NewStyleCard';
import { OutputStyleButton } from './OutputStyleButton';
import { OutputStyleMenu } from './OutputStyleMenu';

export { NewStyleCard } from './NewStyleCard';
export { OutputStyleButton } from './OutputStyleButton';
export { OutputStyleMenu } from './OutputStyleMenu';

export const ExtensionPulseView: DetailRouteView<'extension-pulse'> = observer(() => {
  useLingui();
  const panelTitle = taskflowRenderStore.renderTitle;
  const canvasBg = taskflowRenderStore.canvas?.backgroundImage;

  useEffect(() => {
    logManagerPanelDisplay('ai2ui');
    taskflowRenderStore.refetch();
    taskflowRenderStore.markPatchUpdatesViewed();
  }, []);

  return (
    <div className='flex h-full w-full flex-1 flex-col'>
      <div className='flex items-center px-4 pt-3 pb-3'>
        <div className='flex flex-1 items-center gap-1.5'>
          <h2 className='text-[16px] font-semibold leading-6 text-black-clear-85-v2'>
            {panelTitle ?? <Trans>Pulse</Trans>}
          </h2>
        </div>
        <div className='flex items-center gap-2'>
          {taskflowRenderStore.hasSpec && <OutputStyleButton />}
          {taskflowRenderStore.templateCount > 0 && <OutputStyleMenu />}
        </div>
      </div>

      <div
        className='flex-1 min-h-0 px-4 pb-4 overflow-y-auto overflow-x-hidden'
        style={
          canvasBg
            ? {
                backgroundImage: `url("${canvasBg.replace(/[\\"]/g, '\\$&')}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
              }
            : undefined
        }
      >
        {taskflowRenderStore.hasSpec ? (
          <>
            <NewStyleCard />
            <TaskflowRenderHost />
          </>
        ) : (
          <TaskflowBlankState />
        )}
      </div>
    </div>
  );
});
