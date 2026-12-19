import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  ArchiveIcon,
  BalanceIcon,
  CodeReviewIcon,
  DiffIcon,
  EditorIcon,
  LspIcon,
  McpIcon,
  PermissionsIcon,
  ReviseIcon,
  RobotIcon,
  RulesIcon,
  SetUpIcon,
  SidebarSkillsIcon,
  TerminalIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef } from 'react';
import { appController, type OpenSettingsOptions } from '../../models/AppController';
import { useProductCapabilities } from '../../contexts/ProductCapabilitiesContext';

import { AgentPersonalizationSection } from './AgentPersonalizationSection';
import { ArchiveSection } from './ArchiveSection';
import { DiffSection } from './DiffSection';
import { EditorSection } from './EditorSection';
import { GeneralSection } from './GeneralSection';
import { InternalSection } from './InternalSection';
import { logAppSettingDisplay } from './logAppSetting';
import { LspSection } from './LspSection';
import { MCPSection } from './MCPSection';
import { ModelsSection } from './ModelsSection';
import { PermissionSection } from './PermissionSection';
import { ReviewerSection } from './ReviewerSection';
import {
  SettingsBody,
  SettingsContent,
  SettingsHeader,
  SettingsNavGroupTitle,
  SettingsSidebar,
  SettingsTabItem,
} from './SettingsComponents';
import { SettingsPageViewModel, SettingsSection } from './SettingsPageViewModel';
import { SkillSection } from './SkillSection';
import { SubagentSection } from './SubagentSection';
import { TerminalSection } from './TerminalSection';
import { UserRulesSection } from './UserRulesSection';

interface SidebarItem {
  id: SettingsSection;
  label: string;
  icon?: React.ReactNode;
  description?: string | React.ReactNode;
  noScroll?: boolean;
}

const getSidebarSections = (
  publicAutoUpdate: boolean,
  managerArchive: boolean,
): {
  title?: string;
  items: SidebarItem[];
}[] => {
  const sections: { title?: string; items: SidebarItem[] }[] = [
    {
      items: [
        {
          id: 'general',
          label: t`General`,
          icon: <SetUpIcon size={16} />,
          description: publicAutoUpdate
            ? t`App-wide preferences, appearance, updates, and Enterprise connection`
            : t`App-wide preferences, appearance, and Enterprise connection`,
        },
        {
          id: 'models',
          label: t`Models`,
          icon: <BalanceIcon size={16} />,
          description: t`Choose a specific model when a task needs it. Add models, API keys, or CLI agents to the picker.`,
          noScroll: true,
        },
        {
          id: 'archive',
          label: t`Archive`,
          icon: <ArchiveIcon size={16} />,
          description: managerArchive
            ? t`View, restore, or delete archived managers and projects`
            : t`View, restore, or delete archived projects`,
          noScroll: true,
        },
      ],
    },
    {
      title: t`Customize`,
      items: [
        {
          id: 'user-rules',
          label: t`User rules`,
          icon: <RulesIcon size={16} />,
          description: t`Define your personal defaults—such as preferred output language or whether responses should include code comments. Use these rules to shape Verdent's behavior across all conversations, regardless of topic or project. Verdent will apply them globally during chats and across projects.`,
          noScroll: true,
        },
        {
          id: 'permissions',
          label: t`Permissions`,
          icon: <PermissionsIcon size={16} />,
          description: t`Configure command permissions and security rules`,
        },
        {
          id: 'subagent',
          label: t`Subagents`,
          icon: <RobotIcon size={16} />,
          description: t`Create specialized subagents with custom instructions`,
        },
        {
          id: 'skill',
          label: t`Skills`,
          icon: <SidebarSkillsIcon size={16} />,
          description: t`Turn best practices into reusable capabilities for consistent, automated execution`,
          noScroll: true,
        },
        {
          id: 'mcp',
          label: t`MCP servers`,
          icon: <McpIcon size={16} />,
          description: t`Connect external tools and services through MCP servers`,
        },
        {
          id: 'reviewer',
          label: t`Code review`,
          icon: <CodeReviewIcon size={16} />,
          description: t`Choose the models and rules used for code reviews`,
        },
      ],
    },
    {
      title: t`Coding`,
      items: [
        {
          id: 'terminal',
          label: t`Terminal`,
          icon: <TerminalIcon size={16} />,
          description: t`Configure terminal appearance and behavior`,
        },
        {
          id: 'editor',
          label: t`Editor`,
          icon: <EditorIcon size={16} />,
          description: t`Configure editor appearance and behavior`,
        },
        {
          id: 'diff',
          label: t`Diff`,
          icon: <DiffIcon size={16} />,
          description: t`Configure diff viewer preferences`,
        },
        {
          id: 'lsp',
          label: t`Code intelligence`,
          icon: <LspIcon size={16} />,
          description: t`Code intelligence provides IDE features like go-to-definition, hover info, and diagnostics through Language Server Protocol (LSP)`,
        },
      ],
    },
  ];

  const WEB_MODE_HIDDEN_SECTIONS: SettingsSection[] = [
    'archive',
    'user-rules',
    'permissions',
    'subagent',
    'terminal',
    'editor',
    'diff',
    'lsp',
  ];

  return sections.map(section => ({
    ...section,
    items: section.items.filter(item => !false),
  }));
};

interface SettingsPageProps {
  targetAnchor?: string;
  settingsOptions?: OpenSettingsOptions;
  modelsEntryToken?: number;
}

export const SettingsPage = observer(function SettingsPage({
  targetAnchor,
  settingsOptions,
  modelsEntryToken,
}: SettingsPageProps) {
  const { i18n } = useLingui();
  const { managerArchive, publicAutoUpdate } = useProductCapabilities();
  const viewModel = useMemo(() => new SettingsPageViewModel(), []);

  useEffect(() => {
    viewModel.init();

    // Handle legacy targetAnchor
    if (targetAnchor) {
      viewModel.navigateToTargetIfNeeded(targetAnchor);
    }

    // Handle new settingsOptions format
    if (settingsOptions?.target) {
      viewModel.navigateToTargetIfNeeded(settingsOptions.target);
    }

    // Handle LSP-specific options
    if (settingsOptions?.search) {
      viewModel.setLspSearchQuery(settingsOptions.search);
    }

    return () => {
      viewModel.destroy();
    };
  }, [viewModel, targetAnchor, settingsOptions]);

  // Call telemetry when app settings is accessed
  const hasLoggedDisplayRef = useRef(false);
  useEffect(() => {
    if (hasLoggedDisplayRef.current) return;
    hasLoggedDisplayRef.current = true;

    logAppSettingDisplay({
      activeSection: viewModel.activeSection,
      updateMode: viewModel.config?.updateMode,
    });
  }, []);

  const sections = useMemo(() => {
    const baseSections = getSidebarSections(publicAutoUpdate, managerArchive);

    if (appController.hasInternalAccess) {
      const lastItems = baseSections[baseSections.length - 1].items;
      if (!lastItems.find(item => item.id === 'internal')) {
        lastItems.push({
          id: 'internal',
          label: t`Internal`,
          icon: <ReviseIcon className='w-4 h-4' />,
          description: t`Internal configuration and feature flags`,
        });
      }
    }

    return baseSections;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n.locale, appController.hasInternalAccess, managerArchive, publicAutoUpdate]);

  const getCurrentSectionTitle = () => {
    for (const section of sections) {
      const item = section.items.find(i => i.id === viewModel.activeSection);
      if (item) return item;
    }
    return sections[0].items[0];
  };

  const renderSectionContent = () => {
    switch (viewModel.activeSection) {
      case 'general':
        return <GeneralSection settingsPageVM={viewModel} />;

      case 'user-rules':
        return <UserRulesSection settingsPageVM={viewModel} />;

      case 'permissions':
        return <PermissionSection settingsPageVM={viewModel} />;

      case 'mcp':
        return <MCPSection settingsPageVM={viewModel} />;

      case 'agent-personalization':
        return <AgentPersonalizationSection initialSessionId={settingsOptions?.sessionId} />;

      case 'models':
        return (
          <ModelsSection
            initialTab={settingsOptions?.modelsTab}
            initialAction={settingsOptions?.modelsAction}
            entryToken={modelsEntryToken}
          />
        );

      case 'archive':
        return (
          <ArchiveSection
            initialTab={settingsOptions?.archiveTab}
            initialDetail={settingsOptions?.archiveDetail}
            managersVisible={managerArchive}
          />
        );

      case 'terminal':
        return <TerminalSection settingsPageVM={viewModel} />;

      case 'editor':
        return <EditorSection settingsPageVM={viewModel} />;
      case 'diff':
        return <DiffSection settingsPageVM={viewModel} />;
      case 'internal':
        return <InternalSection settingsPageVM={viewModel} />;
      case 'subagent':
        return <SubagentSection settingsPageVM={viewModel} />;
      case 'skill':
        return <SkillSection settingsOptions={settingsOptions} />;

      case 'reviewer':
        return <ReviewerSection />;

      case 'lsp':
        return <LspSection settingsPageVM={viewModel} />;

      default:
        return null;
    }
  };

  const currentSectionTitle = getCurrentSectionTitle();

  return (
    <SettingsBody>
      {/* Sidebar */}
      <SettingsSidebar
        title={t`Settings`}
        description={t`Manage your preferences`}
        collapseOnNarrow
      >
        {sections.map((section, sectionIndex) => (
          <div
            key={sectionIndex}
            className={`settings-sidebar-nav-group ${sectionIndex > 0 ? 'mx-3 mt-4' : 'mx-3 -mt-7'}`}
          >
            {sectionIndex > 0 && (
              <div className='settings-sidebar-compact-divider hidden mx-1 mb-2 border-t-[0.5px] border-black-clear-8-v2' />
            )}
            <div className='settings-sidebar-tab-list flex flex-col space-y-1'>
              <SettingsNavGroupTitle>{section.title}</SettingsNavGroupTitle>
              {section.items.map(item => (
                <SettingsTabItem
                  key={item.id}
                  data-testid={`settings-tab-${item.id}`}
                  onClick={() => viewModel.setActiveSection(item.id)}
                  active={viewModel.activeSection === item.id}
                  icon={item.icon}
                  label={item.label}
                />
              ))}
            </div>
          </div>
        ))}
      </SettingsSidebar>

      {/* Content Area */}
      <div className='flex-auto min-w-0 flex flex-col relative min-h-0 overflow-hidden bg-background-manager-background-v2'>
        {/* Sticky Header */}
        <SettingsHeader
          title={currentSectionTitle.label}
          description={currentSectionTitle.description}
        />

        {/* Form Content */}
        <SettingsContent noScroll={currentSectionTitle.noScroll}>
          {renderSectionContent()}
        </SettingsContent>
      </div>
    </SettingsBody>
  );
});
