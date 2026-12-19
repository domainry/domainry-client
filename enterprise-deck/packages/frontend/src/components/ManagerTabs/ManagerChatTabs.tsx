import { appViewModel } from '@/components/AppViewModel';
import { appController } from '@/models/AppController';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { ManagerChatTab } from '@/models/TopicStore';
import { topicStore } from '@/models/TopicStore';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { t } from '@lingui/core/macro';
import { ArtifactsIcon, ChatDotsIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { ArtifactsHoverDropdown } from './ArtifactsHoverDropdown';

interface ManagerChatTabsProps {
  sessionId: string;
  session?: SessionModel;
  project?: ProjectModel;
  workspace?: WorkspaceModel;
  trailing?: ReactNode;
}

export const ManagerChatTabs = observer(function ManagerChatTabs({
  sessionId,
  session,
  project,
  workspace,
  trailing,
}: ManagerChatTabsProps) {
  const [artifactsHoverOpen, setArtifactsHoverOpen] = useState(false);
  const activeTab = topicStore.activeTab;

  const TAB_ITEMS: { key: ManagerChatTab; label: string; icon: ReactNode }[] = [
    { key: 'chat', label: t`Chat`, icon: <ChatDotsIcon size={14} /> },
    { key: 'artifacts', label: t`Artifacts`, icon: <ArtifactsIcon size={14} /> },
    // { key: 'task', label: t`Task`, icon: <TodoIcon size={14} /> },
  ];

  const handleTabClick = (tab: ManagerChatTab) => {
    topicStore.setActiveTab(tab);

    // 如果点击的是 Chat 或 Artifacts，需要关掉右侧 task 面板
    if (tab === 'chat' || tab === 'artifacts') {
      embeddedPane.close();
      if (appViewModel.activeRightPanel === 'embedded') {
        appViewModel.setActiveRightPanel(null, { persist: false });
      }
    }
  };

  const isEmbeddedOpen = appViewModel.activeRightPanel === 'embedded';
  const embeddedPane = appController.managerSession.embeddedSessionPane;

  const handleToggleEmbedded = () => {
    if (isEmbeddedOpen) {
      embeddedPane.close();
      appViewModel.setActiveRightPanel(null, { persist: false });
    } else if (embeddedPane.selectedSessionId) {
      appViewModel.setActiveRightPanel('embedded', { persist: false });
    }
  };

  return (
    <div className='relative flex items-center gap-[2px] border-b border-black-clear-4-v2 p-[12px] shrink-0 pt-[0px]'>
      {TAB_ITEMS.map(({ key, label, icon }) => {
        const isActive = activeTab === key;
        const isArtifacts = key === 'artifacts';
        return (
          <div
            key={key}
            className='relative'
            onMouseEnter={() => isArtifacts && setArtifactsHoverOpen(true)}
            onMouseLeave={() => isArtifacts && setArtifactsHoverOpen(false)}
          >
            <button
              type='button'
              onClick={() => handleTabClick(key)}
              className={`flex h-[20px] items-center gap-[5px] px-[8px] text-[12px] font-medium leading-[18px] rounded-[4px] transition-colors cursor-pointer
                ${
                  isActive
                    ? 'text-black-clear-85-v2 bg-black-clear-6-v2'
                    : 'text-black-clear-45-v2 hover:text-black-clear-65-v2 hover:bg-black-clear-4-v2'
                }`}
            >
              {icon}
              {label}
            </button>
            {isArtifacts && artifactsHoverOpen && activeTab !== 'artifacts' && (
              <ArtifactsHoverDropdown
                sessionId={sessionId}
                session={session}
                project={project}
                workspace={workspace}
                onMore={() => handleTabClick('artifacts')}
                onClose={() => setArtifactsHoverOpen(false)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
});
