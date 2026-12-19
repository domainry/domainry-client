import { t } from '@lingui/core/macro';
import type { SkillData } from '@verdent/shared';

import { toastController } from '@/components/Toast';
import type { ModelTransport } from '@/models/modelTransport';
import { ipcService } from '@/services/IPCService';

export async function ensureSkillInstalled(
  skillName: string,
  ctx?: { workspacePath?: string; isRemote?: boolean; projectId?: number },
  transport: Pick<ModelTransport, 'skills'> = ipcService,
): Promise<SkillData | null> {
  const skills = await transport.skills.getSkills(ctx);
  const existing = skills.find(s => s.name === skillName);
  if (existing) return existing;

  const storeSkills = await transport.skills.getStoreSkills(ctx);
  const storeSkill = storeSkills.find(s => s.name === skillName);
  if (!storeSkill) {
    toastController.error({ title: t`Failed to install skill` });
    return null;
  }

  const result = await transport.skills.installFromStore(storeSkill.id, ctx);
  if (result.success) {
    const updatedSkills = await transport.skills.getSkills(ctx);
    const installed = updatedSkills.find(s => s.name === skillName) ?? null;
    toastController.success({ title: t`Skill installed` });
    return installed;
  }
  toastController.error({ title: t`Failed to install skill` });
  return null;
}
