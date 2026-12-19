import { t } from '@lingui/core/macro';
import { Message } from '@verdent/design/v2';

const PROJECT_MODEL_MESSAGE_KEY = 'project-model-added';
const PROJECT_MODEL_MESSAGE_DURATION = 2000;

export function showAddedToProjectModelsMessage(): void {
  Message.success(
    t`Added to project models`,
    PROJECT_MODEL_MESSAGE_DURATION,
    PROJECT_MODEL_MESSAGE_KEY,
  );
}
