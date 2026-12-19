import { t } from '@lingui/core/macro';
import type { SkillImportAdapter } from '@verdent/app-shared-ui/skill-import';
import { ipcService } from './IPCService';

export const desktopSkillImportAdapter: SkillImportAdapter = async importPaths => {
  const result = await ipcService.file.openMultipleFilesDialog({
    title: t`Select Skill Files`,
    filters: [{ name: 'Skill Files', extensions: ['zip', 'skill'] }],
  });
  if (!result.success || !result.data?.length) return null;
  return importPaths(result.data);
};
