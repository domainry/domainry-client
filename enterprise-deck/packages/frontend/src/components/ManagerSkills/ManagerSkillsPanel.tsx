import type { SkillData } from '@verdent/main/types';
import type { UserMessageBlock } from '@verdent/shared';
import { levelToScope } from '@verdent/shared/functions';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';

import {
  SkillSectionBase,
  type SkillSectionDataSource,
} from '@/components/SettingsPage/SkillSectionBase';
import { appController } from '@/models/AppController';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';
import { logManagerConfigClick } from '../ManagerConfig/logManagerConfig';

function addSkillToManagerChat(managerSessionId: string, skill: SkillData) {
  const content: UserMessageBlock[] = [
    {
      type: 'paragraph',
      content: [
        {
          type: 'mention',
          subtype: 'skill',
          skillId: skill.id,
          name: skill.displayName || skill.name,
          description: skill.description,
          scope: levelToScope(skill.level),
        },
        { type: 'text', text: ' ' },
      ],
    },
  ];
  appController.managerSession.cacheDraftForSession(managerSessionId, content, []);
}

function createManagerSkillDataSource(
  managerSessionId: string,
  session: SessionModel,
): SkillSectionDataSource {
  return {
    getSkills: () => ipcService.skills.getManagerSkills(managerSessionId),
    searchSkills: query => ipcService.skills.searchManagerSkills(query, managerSessionId),
    searchStoreSkills: query =>
      ipcService.skills.searchManagerStoreSkills(query, managerSessionId),
    importSkills: paths => {
      logManagerConfigClick('skills_section', 'new_skills', session);
      return ipcService.skills.importForManager(paths, managerSessionId);
    },
    installFromStore: skillId => {
      logManagerConfigClick('skills_section', 'install_skill', session);
      return ipcService.skills.installFromStoreForManager(skillId, managerSessionId);
    },
    deleteSkill: skillId => {
      logManagerConfigClick('skills_section', 'delete_skill', session);
      return ipcService.skills.deleteForManager(skillId, managerSessionId);
    },
    getSkillDetail: (skillId, isStore) => {
      logManagerConfigClick('skills_section', 'skill_item', session);
      return ipcService.skills.getManagerDetail(skillId, isStore, managerSessionId);
    },
  };
}

export const ManagerSkillsPanel = observer(function ManagerSkillsPanel({
  session,
  managerSessionId,
  initialView = 'recommended',
  onClose,
  onOpenManagerChat,
  onInstalledCountChange,
}: {
  session: SessionModel;
  managerSessionId: string;
  initialView?: 'installed' | 'recommended';
  onClose?: () => void;
  onOpenManagerChat?: () => void;
  onInstalledCountChange?: (count: number) => void;
}) {
  const dataSource = useMemo(
    () => createManagerSkillDataSource(managerSessionId, session),
    [managerSessionId, session],
  );

  return (
    <div className='h-full min-h-0 text-black-clear-85-v2'>
      <SkillSectionBase
        variant='full'
        includePluginSkills
        initialCatalogTab={initialView}
        dataSource={dataSource}
        onInstalledCountChange={onInstalledCountChange}
        onAddToChat={skill => {
          logManagerConfigClick('skills_section', 'skill_item', session);
          addSkillToManagerChat(managerSessionId, skill);
          onOpenManagerChat?.();
        }}
        onClose={onClose}
      />
    </div>
  );
});
