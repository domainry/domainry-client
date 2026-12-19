import type { PlanTab } from '@verdent/shared';
import { extractFirstH1 } from '../../../../utils/planHelpers';
import { PlanTab as PlanTabComponent } from '../../PlanTab';
import type { TabDescriptor } from '../types';

interface PlanTabParams {
  toolReqId: string;
  sessionId: string;
  markdown: string;
  editable: boolean;
  title?: string;
}

export const planTabDescriptor: TabDescriptor<PlanTab, PlanTabParams> = {
  type: 'plan',

  getId: params => `plan:${params.sessionId}:${params.toolReqId}`,

  create: async params => {
    const title = params.title || extractFirstH1(params.markdown) || 'Plan';

    return {
      type: 'plan',
      id: planTabDescriptor.getId(params),
      title,
      fileName: title,
      markdown: params.markdown,
      originalMarkdown: params.markdown,
      isDirty: false,
      editable: params.editable,
      toolReqId: params.toolReqId,
      sessionId: params.sessionId,
    };
  },

  Component: PlanTabComponent,

  capabilities: {
    canSave: false,
    showFileIcon: false,
    canDrag: true,
  },
};
