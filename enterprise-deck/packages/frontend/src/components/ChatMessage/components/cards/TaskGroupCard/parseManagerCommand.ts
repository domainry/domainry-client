export {
  isManagerCommand,
  isManagerMessageControl,
  isManagerMessageSend,
  isManagerTaskCreate,
  isManagerTaskStop,
  isManagerTaskWait,
  isManagerUiUpdatePersonalization,
  parseAllTaskCreates,
  parseManagerTaskCommandReferences,
  parseReferencedTaskId,
  parseTaskCreate,
} from '@verdent/shared';
export type {
  ManagerTaskCommandReference,
  ManagerTaskCommandReferenceKind,
  ParsedManagerTaskCreate as ParsedTaskCreate,
} from '@verdent/shared';
