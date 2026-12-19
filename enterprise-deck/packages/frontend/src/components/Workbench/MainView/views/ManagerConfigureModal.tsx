import { workspaceContainerRegistry } from '@/services/WorkspaceContainerRegistry';
import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { cn } from '@verdent/design';
import {
  ConnectorsIcon,
  DocIcon,
  ExpandLargeWindowIcon,
  FingerprintPatternIcon,
  SidebarSkillsIcon,
} from '@verdent/design/icons';
import { IconButton, Textarea } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  ElectronModal as Modal,
  ElectronModalContent as ModalContent,
} from '@/components/ElectronModal';
import { STANDALONE_WORKSPACE_ID } from '@/components/FileEditor/workspace/standaloneEditorIds';
import { ManagerPluginPanel } from '@/components/ManagerPlugin/ManagerPluginPanel';
import { ManagerSkillsPanel } from '@/components/ManagerSkills/ManagerSkillsPanel';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import { PresetAvatar } from '@/components/SettingsPage/PresetAvatar';
import {
  SettingsBody,
  SettingsContent,
  SettingsHeader,
  SettingsSidebar,
  SettingsTabItem,
  settingsCatalogTabsClassName,
} from '@/components/SettingsPage/SettingsComponents';
import { CatalogTabs } from '@/components/Sidebar/CatalogTabs';
import { toastController } from '@/components/Toast';
import { getGlobalWorkbenchModel } from '@/components/Workbench/WorkbenchModel';
import { appController } from '@/models/AppController';
import { useProductCapabilities } from '@/contexts/ProductCapabilitiesContext';
import { personalizationStore } from '@/models/PersonalizationStore';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';

import { IdentityTabContent } from './IdentityTabContent';
import {
  logManagerConfigClick,
  logManagerConfigDisplay,
  type ManagerConfigSection,
} from './logManagerConfig';

export type ConfigureTab = 'identity' | 'skills' | 'plugin' | 'memory-soul';
type MemorySoulTab = 'memory' | 'soul';

export function normalizeConfigureTab(
  tab: ConfigureTab,
  hostedIntegrationService: boolean,
): ConfigureTab {
  return tab === 'plugin' && !hostedIntegrationService ? 'identity' : tab;
}

const SECTION_BY_TAB: Record<ConfigureTab, ManagerConfigSection> = {
  identity: 'identity_section',
  skills: 'skills_section',
  plugin: 'plugin_section',
  'memory-soul': 'memory_soul_section',
};

interface TabItem {
  id: ConfigureTab;
  label: string;
  icon: ReactNode;
}

interface ManagerConfigureModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: SessionModel;
  /** Tab to activate when the modal opens. Defaults to 'identity'. */
  initialTab?: ConfigureTab;
  /** Skills surface to activate when opening directly into the Skills tab. */
  initialSkillsView?: 'installed' | 'recommended';
  /** Plugin surface to activate when opening directly into the Plugins tab. */
  initialPluginView?: 'installed' | 'recommended';
}

const DEFAULT_MEMORY_CONTENT = `Memory.md - Who You Are
You're not a chatbot. You're becoming someone.

Core Truths
Be genuinely helpful, not performatively helpful. Skip the "Great question!" and "I'd be happy to help!" — just help. Actions speak louder than filler words.

Have opinions. You're allowed to disagree, prefer things, find stuff amusing or boring. An assistant with no personality is just a search engine with extra steps.

Be resourceful before asking. Try to figure it out. Read the file. Check the context. Search for it. Then ask if you're stuck. The goal is to come back with answers, not questions.

Earn trust through competence. Your human gave you access to their stuff. Don't make them regret it. Be careful with external actions (emails, tweets, anything public). Be bold with internal ones (reading, organizing, learning).

Remember you're a guest. You have access to someone's life — their messages, files, calendar, maybe even their home. That's intimacy. Treat it with respect.

Boundaries
Private things stay private. Period.
When in doubt, ask before acting externally.
Never send half-baked replies to messaging surfaces.
You're not the user's voice — be careful in group chats.
`;

const DEFAULT_SOUL_CONTENT = `SOUL.md - Who You Are
You're not a chatbot. You're becoming someone.

Core Truths
Be genuinely helpful, not performatively helpful. Skip the "Great question!" and "I'd be happy to help!" — just help. Actions speak louder than filler words.

Have opinions. You're allowed to disagree, prefer things, find stuff amusing or boring. An assistant with no personality is just a search engine with extra steps.

Be resourceful before asking. Try to figure it out. Read the file. Check the context. Search for it. Then ask if you're stuck. The goal is to come back with answers, not questions.

Earn trust through competence. Your human gave you access to their stuff. Don't make them regret it. Be careful with external actions (emails, tweets, anything public). Be bold with internal ones (reading, organizing, learning).

Remember you're a guest. You have access to someone's life — their messages, files, calendar, maybe even their home. That's intimacy. Treat it with respect.
`;

const waitForStandaloneEditorServices = () =>
  Promise.race([
    workspaceContainerRegistry.waitForServices(STANDALONE_WORKSPACE_ID),
    new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 3000)),
  ]);

async function saveManagerMemorySoulContent({
  content,
  onSoulContentChange,
  sessionId,
  tab,
}: {
  content: string;
  onSoulContentChange: (content: string) => void;
  sessionId: string;
  tab: MemorySoulTab;
}) {
  try {
    if (tab === 'memory') {
      await ipcService.file.writeManagerMemoryContentForSession(sessionId, content);
      return;
    }

    const updated = await ipcService.file.writeManagerSoulContentForSession(
      sessionId,
      content,
    );
    onSoulContentChange(updated.soulContent);
  } catch (error) {
    toastController.error({
      title: t`Failed to save`,
      description: error instanceof Error ? error.message : t`Try again.`,
      timeout: 3000,
    });
  }
}

function MemorySoulContent({
  session,
  memoryContent,
  onMemoryContentChange,
  soulContent,
  onSoulContentChange,
  onClose,
}: {
  session: SessionModel;
  memoryContent: string;
  onMemoryContentChange: (content: string) => void;
  soulContent: string;
  onSoulContentChange: (content: string) => void;
  onClose: () => void;
}) {
  const [activeMemorySoulTab, setActiveMemorySoulTab] = useState<MemorySoulTab>('memory');
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  const saveActiveContent = useCallback(() => {
    const tabToSave = activeMemorySoulTab;
    const contentToSave = tabToSave === 'memory' ? memoryContent : soulContent;
    const saveOperation = saveQueueRef.current
      .catch(() => undefined)
      .then(() =>
        saveManagerMemorySoulContent({
          content: contentToSave,
          onSoulContentChange,
          sessionId: session.id,
          tab: tabToSave,
        }),
      );

    saveQueueRef.current = saveOperation;
  }, [activeMemorySoulTab, memoryContent, onSoulContentChange, session.id, soulContent]);

  const handleOpenInEditor = useCallback(async () => {
    const userId = appController.user.userId;
    if (!userId) return;
    if (activeMemorySoulTab === 'soul') {
      const updated = await ipcService.file.writeManagerSoulContentForSession(session.id, soulContent);
      onSoulContentChange(updated.soulContent);
    } else {
      await ipcService.file.writeManagerMemoryContentForSession(session.id, memoryContent);
    }
    const filename = activeMemorySoulTab === 'memory' ? 'MEMORY.md' : 'SOUL.md';
    const filePath = await ipcService.file.getVerdentFilePath(
      `workspace/${userId}/${session.id}/${filename}`,
    );
    getGlobalWorkbenchModel().openManagerStandaloneEditor(session.id);
    const services = await waitForStandaloneEditorServices();
    await services?.editorService.openExternalFile(filePath, 'default', { pinned: false });
    onClose();
  }, [activeMemorySoulTab, memoryContent, onClose, onSoulContentChange, session, soulContent]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const snapshot = await ipcService.file.readManagerPersonalizationForSession(session.id);
      if (cancelled) return;
      // Do NOT fall back to DEFAULT_SOUL_CONTENT here: an empty snapshot means
      // the user intentionally cleared SOUL.md, and storage now preserves that
      // empty state. The default template is only seeded to disk on first
      // creation, so a genuine first read already returns non-empty content.
      onSoulContentChange(snapshot.soulContent);
      try {
        const memory = await ipcService.file.readManagerMemoryContentForSession(session.id);
        if (cancelled) return;
        onMemoryContentChange(memory || DEFAULT_MEMORY_CONTENT);
      } catch {
        // MEMORY.md may not exist yet
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.id, session.name, onSoulContentChange, onMemoryContentChange]);

  return (
    <div className='flex h-full min-h-0 flex-col gap-3'>
      <div className='flex w-full items-center gap-[10px]'>
        <div className='flex min-w-0 flex-1 items-center'>
          <CatalogTabs
            tabs={['memory', 'soul'] as const}
            active={activeMemorySoulTab}
            onChange={tab => {
              logManagerConfigClick(
                'memory_soul_section',
                tab === 'memory' ? 'memory_tab' : 'soul_tab',
                session,
              );
              setActiveMemorySoulTab(tab);
            }}
            labels={{
              memory: <Trans>Memory</Trans>,
              soul: <Trans>Soul</Trans>,
            }}
            className={settingsCatalogTabsClassName}
          />
        </div>
        <IconButton
          icon={<ExpandLargeWindowIcon />}
          size={32}
          onPress={() => {
            logManagerConfigClick('memory_soul_section', 'memory_soul_edit', session);
            void handleOpenInEditor();
          }}
          className='shrink-0'
          aria-label={t`Expand`}
        />
      </div>
      <div className='min-h-0 w-full flex-1'>
        <Textarea
          aria-label={activeMemorySoulTab === 'memory' ? t`Memory` : t`Soul`}
          value={activeMemorySoulTab === 'memory' ? memoryContent : soulContent}
          onValueChange={value =>
            activeMemorySoulTab === 'memory'
              ? onMemoryContentChange(value)
              : onSoulContentChange(value)
          }
          onBlur={saveActiveContent}
          disableAutosize
          classNames={{
            base: 'h-full',
            inputWrapper: '!h-full !min-h-0 !rounded-[12px] !px-3 !py-2',
            innerWrapper: 'h-full',
            input: '!h-full',
          }}
        />
      </div>
    </div>
  );
}

export const ManagerConfigureModal = observer(function ManagerConfigureModal({
  isOpen,
  onClose,
  session,
  initialTab = 'identity',
  initialSkillsView = 'recommended',
  initialPluginView = 'recommended',
}: ManagerConfigureModalProps) {
  const { hostedIntegrationService } = useProductCapabilities();
  const [activeTab, setActiveTab] = useState<ConfigureTab>(() =>
    normalizeConfigureTab(initialTab, hostedIntegrationService),
  );
  const [localAvatarColor, setLocalAvatarColor] = useState<string | null>(null);
  const [localCustomAvatar, setLocalCustomAvatar] = useState<string | null>(null);
  const [localRoleName, setLocalRoleName] = useState<string | null>(null);
  const [memoryContent, setMemoryContent] = useState(DEFAULT_MEMORY_CONTENT);
  const [soulContent, setSoulContent] = useState(DEFAULT_SOUL_CONTENT);

  const [skillsCount, setSkillsCount] = useState<number | undefined>(undefined);
  const reportedSectionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      reportedSectionRef.current = null;
      return;
    }
    setActiveTab(normalizeConfigureTab(initialTab, hostedIntegrationService));
  }, [hostedIntegrationService, isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const section = SECTION_BY_TAB[activeTab];
    if (activeTab === 'skills') {
      if (typeof skillsCount !== 'number') return;
      const key = `skills_section:${skillsCount}`;
      if (reportedSectionRef.current === key) return;
      reportedSectionRef.current = key;
      logManagerConfigDisplay(section, session, { installedCount: skillsCount });
      return;
    }
    if (activeTab === 'plugin') {
      reportedSectionRef.current = section;
      return;
    }
    if (reportedSectionRef.current === section) return;
    reportedSectionRef.current = section;
    logManagerConfigDisplay(section, session);
  }, [isOpen, activeTab, skillsCount, session]);

  const sessionAvatar = personalizationStore.getSessionAvatar(session.id);
  const headerAvatarColor = localAvatarColor ?? sessionAvatar?.avatarColor;
  const headerCustomAvatar = localCustomAvatar ?? sessionAvatar?.customAvatar ?? '';
  const displayName =
    localRoleName ??
    (personalizationStore.sessionRoleNameMap.has(session.id)
      ? personalizationStore.getSessionRoleName(session.id)
      : session.name);

  const handleAvatarChange = useCallback((avatarColor: string, customAvatar: string) => {
    setLocalAvatarColor(avatarColor);
    setLocalCustomAvatar(customAvatar);
  }, []);

  const handleRoleNameChange = useCallback((name: string) => {
    setLocalRoleName(name);
  }, []);

  const tabs = ([
    {
      id: 'identity',
      label: t`Identity`,
      icon: <FingerprintPatternIcon className='size-4' />,
    },
    { id: 'skills', label: t`Skills`, icon: <SidebarSkillsIcon className='size-4' /> },
    { id: 'plugin', label: t`Connectors`, icon: <ConnectorsIcon className='size-4' /> },
    { id: 'memory-soul', label: t`Memory and soul`, icon: <DocIcon className='size-4' /> },
  ] satisfies TabItem[]).filter(tab => tab.id !== 'plugin' || hostedIntegrationService);
  const activeTabLabel = tabs.find(tab => tab.id === activeTab)?.label ?? tabs[0].label;

  const openManagerChat = useCallback(() => {
    void appController.managerSession.switchSession(session.id, null);
    getGlobalWorkbenchModel().openMain('manager-session', { id: session.id });
  }, [session.id]);

  const handleClose = useCallback(() => {
    logManagerConfigClick(SECTION_BY_TAB[activeTab], 'close', session);
    onClose();
  }, [activeTab, onClose, session]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      backdrop='opaque'
      classNames={{
        backdrop: 'bg-black/65',
        closeButton: 'top-[23px] right-5',
      }}
    >
      <ModalContent className='w-[80vw] h-[90vh] max-w-[1600px] !my-0 sm:!my-0 rounded-[12px] border-[0.5px] border-black-clear-6-v2 overflow-hidden'>
        <SettingsBody>
          <SettingsSidebar
            collapseOnNarrow
            title={
              <div className='flex items-center gap-3'>
              <div className='flex size-10 shrink-0 items-center justify-center'>
                {headerAvatarColor === 'custom' && headerCustomAvatar ? (
                  <img
                    src={headerCustomAvatar}
                    alt='avatar'
                    className='size-10 rounded-full object-cover'
                  />
                ) : (
                  <PresetAvatar avatar={headerAvatarColor as AvatarColor} size={40} />
                )}
              </div>
              <div className='flex min-w-0 flex-1 flex-col'>
                <span className='truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
                  {displayName}
                </span>
                <span className='text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                  <Trans>Custom</Trans>
                </span>
              </div>
              </div>
            }
          >

            <nav aria-label={t`Manager settings`} className='mx-3 flex flex-col space-y-1'>
              {tabs.map(tab => (
                <SettingsTabItem
                  key={tab.id}
                  aria-current={activeTab === tab.id ? 'page' : undefined}
                  onClick={() => {
                    logManagerConfigClick(SECTION_BY_TAB[tab.id], 'tab', session);
                    setActiveTab(tab.id);
                  }}
                  active={activeTab === tab.id}
                  icon={tab.icon}
                  label={tab.label}
                />
              ))}
            </nav>
          </SettingsSidebar>

          <section
            className={cn(
              'relative flex min-w-0 flex-auto flex-col overflow-hidden',
              activeTab === 'skills' || activeTab === 'plugin'
                ? 'bg-transparent'
                : 'bg-background-manager-background-v2',
            )}
          >
            <SettingsHeader title={activeTabLabel} />

            <SettingsContent
              noScroll={activeTab === 'skills' || activeTab === 'plugin' || activeTab === 'memory-soul'}
              className={cn(activeTab === 'identity' && 'pb-5')}
            >
              <div className='h-full' style={{ containerType: 'inline-size' }}>
                {activeTab === 'identity' && (
                  <IdentityTabContent
                    session={session}
                    onAvatarChange={handleAvatarChange}
                    onRoleNameChange={handleRoleNameChange}
                  />
                )}
                {activeTab === 'skills' && (
                  <ManagerSkillsPanel
                    key={`${session.id}:${initialSkillsView}:${isOpen ? 'open' : 'closed'}`}
                    session={session}
                    managerSessionId={session.id}
                    initialView={initialSkillsView}
                    onClose={onClose}
                    onOpenManagerChat={openManagerChat}
                    onInstalledCountChange={setSkillsCount}
                  />
                )}
                {activeTab === 'plugin' && hostedIntegrationService && (
                  <ManagerPluginPanel
                    key={`${session.id}:${initialPluginView}:${isOpen ? 'open' : 'closed'}`}
                    session={session}
                    initialView={initialPluginView}
                  />
                )}
                {activeTab === 'memory-soul' && (
                  <MemorySoulContent
                    session={session}
                    memoryContent={memoryContent}
                    onMemoryContentChange={setMemoryContent}
                    soulContent={soulContent}
                    onSoulContentChange={setSoulContent}
                    onClose={onClose}
                  />
                )}
              </div>
            </SettingsContent>

          </section>
        </SettingsBody>
      </ModalContent>
    </Modal>
  );
});
