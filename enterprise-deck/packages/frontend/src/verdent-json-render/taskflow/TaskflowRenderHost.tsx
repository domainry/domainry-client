import { JSONUIProvider, Renderer } from '../react';
import { observer } from 'mobx-react-lite';

import { buildTaskflowRenderSessionKey, taskflowRenderStore } from './store';
import { taskflowRegistry, CanvasFontColorContext } from './registry';

/**
 * Renders the taskflow render spec via Verdent's local json-render runtime.
 *
 * The caller is responsible for calling
 * `taskflowRenderStore.init()` / `dispose()`.
 */
export const TaskflowRenderHost = observer(function TaskflowRenderHost() {
  const { spec, validationStatus, canvas, templateId } = taskflowRenderStore;

  if (validationStatus === 'invalid') {
    return (
      <div className='flex items-center justify-center py-4'>
        <span className='text-xs text-[var(--color-status-error-error-v2,#ef4444)]'>
          Invalid render spec
        </span>
      </div>
    );
  }

  if (!spec) {
    return null;
  }

  const initialState = spec.state;
  const renderSessionKey = buildTaskflowRenderSessionKey(templateId, spec);

  return (
    <div className='w-full'>
      <CanvasFontColorContext.Provider value={canvas?.fontColor}>
        <JSONUIProvider
          key={renderSessionKey}
          registry={taskflowRegistry}
          initialState={initialState}
        >
          <Renderer spec={spec} registry={taskflowRegistry} />
        </JSONUIProvider>
      </CanvasFontColorContext.Provider>
    </div>
  );
});
