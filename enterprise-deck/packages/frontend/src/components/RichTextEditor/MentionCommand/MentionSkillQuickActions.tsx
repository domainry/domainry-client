import { t } from '@lingui/core/macro';
import { importSelectedSkills } from '@verdent/app-shared-ui/skill-import';
import { useState } from 'react';
import { SkillsQuickActions } from '@/components/Skill/SkillsQuickActions';
import { toastController } from '@/components/Toast';
import { appController } from '../../../models/AppController';

import { ipcService } from '../../../services/IPCService';
import { translateDuplicateSkillImportError } from '../../../utils/skillImportError';
import type { MentionContext } from './MentionContext';
import type { MentionResult } from './MentionController';

type SkillMentionResult = Extract<MentionResult, { type: 'skill' }>;

export function MentionSkillQuickActions({
  context,
  onClose,
  onCommitSkill,
  onRefresh,
}: {
  context: MentionContext;
  onClose: () => void;
  onCommitSkill: (item: SkillMentionResult) => void;
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  const getSkillContext = () => ({
    workspacePath: context.getWorkingDir() || undefined,
    projectId: context.getProjectId(),
  });

  const handleImport = async () => {
    setBusy(true);
    try {
      const result = await importSelectedSkills(async paths => {
        const managerSessionId = context.isManagerMode?.()
          ? appController.managerSession.session?.id
          : undefined;
        if (managerSessionId) {
          return ipcService.skills.importForManager(paths, managerSessionId);
        }

        return ipcService.skills.import(paths);
      });

      if (!result) return;
      if (result.success > 0) {
        toastController.success({ title: t`Skills imported successfully` });
        await onRefresh();
      } else {
        toastController.error({
          title: t`Failed to import skills`,
          description:
            translateDuplicateSkillImportError(result.failed[0]?.error || '') ??
            result.failed[0]?.error,
        });
      }
    } catch (error) {
      toastController.error({ title: t`Failed to import skills`, error });
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    setBusy(true);
    try {
      const transport = context.isManagerMode?.()
        ? ipcService
        : (context.getTransport?.() ?? ipcService);
      const allSkills = await transport.skills.getSkills(getSkillContext());
      const skill = allSkills.find(
        item => item.id === 'skill-creator' || item.name === 'skill-creator',
      );
      if (!skill) {
        toastController.warn({ title: t`Skill Creator not found` });
        return;
      }
      onCommitSkill({
        type: 'skill',
        key: skill.id,
        skill: {
          id: skill.id,
          name: skill.name,
          displayName: skill.displayName,
          description: skill.description,
          score: 100,
          highlights: [],
          source: skill.source,
          level: skill.level,
        },
      });
      onClose();
    } catch (error) {
      toastController.error({ title: t`Failed to load skills`, error });
    } finally {
      setBusy(false);
    }
  };

  const handleManage = () => {
    if (context.isManagerMode?.()) {
      const managerSessionId = appController.managerSession.session?.id;
      if (managerSessionId) {
        appController.managerSession.requestConfigure(managerSessionId, 'skills');
      }
    } else {
      appController.openSettings({ target: 'skill', skillsTab: 'installed' });
    }
    onClose();
  };

  const handleMarketplace = () => {
    appController.openSettings({ target: 'skill', skillsTab: 'recommended' });
    onClose();
  };

  return (
    <SkillsQuickActions
      busy={busy}
      inlineSubmenu
      onImport={() => void handleImport()}
      onCreate={() => void handleCreate()}
      onMarketplace={context.isManagerMode?.() ? undefined : handleMarketplace}
      onManage={handleManage}
    />
  );
}
