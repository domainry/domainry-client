import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import * as Icons from '../src/icons';

const iconCategories = {
  Dialog: [
    'AddIcon',
    'AddchatIcon',
    'AddContextIcon',
    'AgentIcon',
    'BalanceIcon',
    'Chat1Icon',
    'CommandIcon',
    'DeepResearchIcon',
    'Fast1Icon',
    'Fast2Icon',
    'LightBulbIndividualIcon',
    'LightBulbIndividualFillingIcon',
    'LightBulbLitIcon',
    'LightBulbNotLitIcon',
    'PlanIcon',
    'RobotIcon',
    'SendIcon',
    'SendToChatIcon',
    'SidebarNewTaskDraftIcon',
    'StopIcon',
    'ToolIcon',
    'ToolsIcon',
  ],
  Layout: [
    'AboveNotOpenIcon',
    'AboveOpenIcon',
    'BottomFillIcon',
    'CenterFillIcon',
    'Collapse1Icon',
    'DownNotOpenIcon',
    'DownOpenIcon',
    'Expand1Icon',
    'ExpandLargeWindowIcon',
    'LeftFillIcon',
    'LeftNotOpenIcon',
    'LeftOpenIcon',
    'RightFillIcon',
    'RightIcon',
    'RightNotOpenIcon',
    'RightOpenIcon',
    'MyCreationsPresentationIcon',
    'SidebarCapabilitiesThumbIcon',
    'SidebarIcon',
    'SideNavigationIcon',
    'UnionIcon',
    'Union1Icon',
    'Union2Icon',
    'Union3Icon',
    'Union4Icon',
    'Union5Icon',
    'Union6Icon',
  ],
  Arrow: [
    'AheadIcon',
    'ArrowDownAIcon',
    'ArrowDownBIcon',
    'ArrowLeftIcon',
    'ArrowRightIcon',
    'ArrowUpAIcon',
    'ArrowUpBIcon',
    'BackIcon',
    'BackSideIcon',
    'Collapse2Icon',
    'DownIcon',
    'DownloadAppIcon',
    'DownloadPlanWindowIcon',
    'Expand2Icon',
    'Expand3Icon',
    'ForwardPlanWindowIcon',
    'JumpIcon',
    'LoginIcon',
    'RollbackFillingIcon',
    'RollbackLineIcon',
    'ShareIcon',
    'UpIcon',
    'UploadIcon',
  ],
  Action: [
    'ArchiveIcon',
    'CenterAlignmentIcon',
    'CircularPauseIcon',
    'CodebaseIndexingIcon',
    'CoderIcon',
    'Collapse3Icon',
    'CopyAIcon',
    'CopyBIcon',
    'CopyIcon',
    'DeleteIcon',
    'DiagonalCollapseIcon',
    'DiagonalExpandIcon',
    'DiceRandomizeIcon',
    'DragIcon',
    'EditPlanWindowIcon',
    'EnlargeIcon',
    'HandGrabIcon',
    'IncreaseIcon',
    'LeftAlignmentIcon',
    'MaximizeIcon',
    'MinimizeIcon',
    'MoreIcon',
    'NewProjectAddIcon',
    'NewDialogueIcon',
    'OrderedSortIcon',
    'PinIcon',
    'PinIconOutline',
    'QueueIcon',
    'ReduceIcon',
    'RefreshIcon',
    'RefreshCwIcon',
    'RightAlignmentIcon',
    'ShrinkIcon',
    'SquareEnlargeIcon',
    'SquareShrinkIcon',
    'UnarchiveIcon',
    'UnorderedSortIcon',
    'UnpinIcon',
  ],
  Select: [
    'CheckIcon',
    'ClosureIcon',
    'LassoSelectIcon',
    'NotSelectableIcon',
    'NotSelectedIcon',
    'NotSelectedHoverIcon',
    'RadioCheckedIcon',
    'RadioUncheckedIcon',
    'RadioUncheckedHoverIcon',
    'SelectIcon',
    'SelectModeIcon',
    'SelectedOkIcon',
  ],
  Hint: [
    'CursorIcon',
    'DeleteKeyIcon',
    'GitIcon',
    'GitMergeIcon',
    'GitPullRequestIcon',
    'GitPullRequestCreateIcon',
    'GitWarnIcon',
    'HintiLineIcon',
    'HintiFillingIcon',
    'HintiFilling2Icon',
    'MaccommandIcon',
    'QuestionCircleIcon',
    'ShiftIcon',
    'TerminalCompleteIcon',
    'TerminalCompleteFillingIcon',
    'TerminalFailureIcon',
    'TerminalFailureFillingIcon',
    'TerminalFillingIcon',
    'TimeIcon',
    'SshLinkIcon',
    'SshLinkOffIcon',
    'WarnLineIcon',
    'WarnFillingIcon',
  ],
  Info: [
    'Chat2Icon',
    'CodeReviewIcon',
    'DifflensIcon',
    'DocListIcon',
    'EarthIcon',
    'EarthMapIcon',
    'Website2Icon',
    'Website3Icon',
    'EnterButtonIcon',
    'EnterButtonLineIcon',
    'MermaidIcon',
    'ModulePermissionsIcon',
    'NextActionIcon',
    'PauseIcon',
    'PermissionsIcon',
    'PraiseLineIcon',
    'PraiseFillingIcon',
    'PulseIcon',
    'ReportIcon',
    'ReviseIcon',
    'SearchEditorNewIcon',
    'SearchIcon',
    'SearchEditorNewIcon',
    'SessBrowserIcon',
    'StepOnLineIcon',
    'StepOnFillingIcon',
    'SummaryIcon',
    'TerminalIcon',
    'TerminalBackendIcon',
    'TimeLineIcon',
    'TodoIcon',
    'TodoCurIcon',
    'TodoNsIcon',
    'VerifyIcon',
  ],
  File: [
    'AverageColumnsIcon',
    'BoardFullIcon',
    'CollapseFileTreeIcon',
    'DiffIcon',
    'DiffLrIcon',
    'DiffUdIcon',
    'DocumentIcon',
    'Document2Icon',
    'Document2FillingIcon',
    'Document3Icon',
    'DocumentAddIcon',
    'EditorDeckIcon',
    'EditorIcon',
    'EditorFillingIcon',
    'ExpandFileTreeIcon',
    'Folder1Icon',
    'Folder2Icon',
    'Folder3Icon',
    'FolderNewIcon',
    'MultipleFilesIcon',
    'MultipleFilesFillingIcon',
    'NewProjectIcon',
    'OpenFileIcon',
    'RepositoryAddIcon',
  ],
  Misc: [
    'AccountIcon',
    'AnalyticsIcon',
    'Arrow1Icon',
    'Arrow2Icon',
    'ArtifactsIcon',
    'AutomationsIcon',
    'BarChartIcon',
    'BrowserIcon',
    'CapabilitiesIcon',
    'ChannelsIcon',
    'ChannelsFailedIcon',
    'ChatFinishedIcon',
    'ChatInprogressIcon',
    'ChatInprogressLineIcon',
    'ClearIcon',
    'Cloud2Icon',
    'CloudAddIcon',
    'CloudFailedIcon',
    'CloudFullIcon',
    'CloudIcon',
    'CodeIcon',
    'ConnectorsIcon',
    'CookieIcon',
    'CreditsIcon',
    'DarkModeIcon',
    'DisconnectIcon',
    'DocIcon',
    'ExitIcon',
    'FeedbackDeckIcon',
    'FeedbackIcon',
    'FingerprintPatternIcon',
    'ForkIcon',
    'GiftBoxIcon',
    'GoogleColorIcon',
    'HideIcon',
    'HistoryIcon',
    'HomeIcon',
    'HooksIcon',
    'ImageIcon',
    'KeyIcon',
    'KeyboardIcon',
    'LightModeIcon',
    'ListFilterIcon',
    'LoadingIcon',
    'LspIcon',
    'ManagerChannelsIcon',
    'MatchCaseIcon',
    'McpIcon',
    'MemoryIcon',
    'MergeIcon',
    'Mobile1Icon',
    'MobileIcon',
    'ModelsIcon',
    'NotifyIcon',
    'PersonalizationIcon',
    'NewtaskIcon',
    'PaidUpgradeIcon',
    'PinInprogressIcon',
    'ProjectRulesIcon',
    'PreviewIcon',
    'ProIcon',
    'Publish2Icon',
    'PublishIcon',
    'QrIcon',
    'RegisterIcon',
    'RelatedIcon',
    'RepositoryIcon',
    'ResourceIcon',
    'RocketIcon',
    'RulesIcon',
    'SelectModeIcon',
    'SetUpIcon',
    'SetUpFloatIcon',
    'ShowIcon',
    'SidebarAutomationsIcon',
    'SidebarCapabilitiesIcon',
    'SidebarChannelsIcon',
    'SidebarChevronIcon',
    'SidebarMyCreationsIcon',
    'SidebarNewTaskIcon',
    'SidebarPluginIcon',
    'SidebarSkillsIcon',
    'SidebarTemplateIcon',
    'SlidesIcon',
    'SshLinkIcon',
    'SshLinkOffIcon',
    'SubstractIcon',
    'SwitchIcon',
    'Switch2Icon',
    'SystemIcon',
    'TabletIcon',
    'TagsIcon',
    'TagsFullIcon',
    'TaskIcon',
    'TasksIcon',
    'DesignModeIcon',
    'TeamIcon',
    'TemplateIcon',
    'TollsIcon',
    'UnpinIcon',
    'UnreadMessagesIcon',
    'UserEmptyIcon',
    'UserIcon',
    'UserRulesIcon',
    'UsageIcon',
    'WorkflowIcon',
  ],
  IM: ['SlackIcon', 'TelegramIcon'],
  Model: [
    'AnthropicColorIcon',
    'ClaudeColorIcon',
    'ClaudecodeColorIcon',
    'CodexColorIcon',
    'DeepseekColorIcon',
    'GeminiColorIcon',
    'GlmIcon',
    'GptColorIcon',
    'KimiColorIcon',
    'MinimaxColorIcon',
    'OpencodeColorIcon',
    'OpenRouterColorIcon',
    'PiColorIcon',
    'QwenColorIcon',
  ],
  Session: [
    'AiDarkIcon',
    'AiDarkColorIcon',
    'AiFullIcon',
    'AiLightIcon',
    'AiLightColorIcon',
    'TouxiangColorIcon',
  ],
  Logo: [
    'AppleIcon',
    'CssIcon',
    'DiscordIcon',
    'HtmlIcon',
    'JetbrainsIcon',
    'JSIcon',
    'LinkedinIcon',
    'LogoDarkIcon',
    'LogoLightIcon',
    'ReactIcon',
    'TSIcon',
    'VerdentLogoIcon',
    'VscodeIcon',
    'WindowsIcon',
    'XIcon',
  ],
};

const unusedIconNames = new Set([
  'AboveNotOpenIcon',
  'AboveOpenIcon',
  'AddContextIcon',
  'AddchatIcon',
  'AiDarkIcon',
  'AiLightColorIcon',
  'AiLightIcon',
  'Arrow1Icon',
  'Arrow2Icon',
  'ArrowLeftIcon',
  'AutomationsIcon',
  'AverageColumnsIcon',
  'BoardFullIcon',
  'BottomFillIcon',
  'BrowserIcon',
  'CapabilitiesIcon',
  'CenterAlignmentIcon',
  'CenterFillIcon',
  'ChannelsFailedIcon',
  'ChatFinishedIcon',
  'ChatInprogressIcon',
  'ClearIcon',
  'CloudAddIcon',
  'CloudFullIcon',
  'Collapse2Icon',
  'CopyBIcon',
  'CssIcon',
  'DarkModeIcon',
  'DeepResearchIcon',
  'DifflensIcon',
  'DisconnectIcon',
  'DiscordIcon',
  'Document2FillingIcon',
  'DownNotOpenIcon',
  'DownOpenIcon',
  'DownloadAppIcon',
  'DragIcon',
  'EditorDeckIcon',
  'EditorFillingIcon',
  'EnterButtonIcon',
  'ExitIcon',
  'Expand2Icon',
  'Fast1Icon',
  'Fast2Icon',
  'FeedbackDeckIcon',
  'ForwardPlanWindowIcon',
  'GitIcon',
  'GlmIcon',
  'GptColorIcon',
  'HistoryIcon',
  'HooksIcon',
  'HintiFilling2Icon',
  'JSIcon',
  'JetbrainsIcon',
  'KeyboardIcon',
  'KimiColorIcon',
  'LeftAlignmentIcon',
  'LeftNotOpenIcon',
  'LeftOpenIcon',
  'LightBulbIndividualFillingIcon',
  'LightBulbLitIcon',
  'LightBulbNotLitIcon',
  'LightModeIcon',
  'LinkedinIcon',
  'LoginIcon',
  'LspIcon',
  'ManagerChannelsIcon',
  'MatchCaseIcon',
  'MemoryIcon',
  'MergeIcon',
  'MermaidIcon',
  'Mobile1Icon',
  'MobileIcon',
  'ModulePermissionsIcon',
  'MultipleFilesFillingIcon',
  'NewProjectIcon',
  'NextActionIcon',
  'NotifyIcon',
  'OrderedSortIcon',
  'PaidUpgradeIcon',
  'PauseIcon',
  'PinInprogressIcon',
  'PraiseFillingIcon',
  'PraiseLineIcon',
  'PreviewIcon',
  'ProIcon',
  'ProjectRulesIcon',
  'QrIcon',
  'QuestionCircleIcon',
  'ReactIcon',
  'RegisterIcon',
  'ReportIcon',
  'RepositoryAddIcon',
  'ReviseIcon',
  'RightAlignmentIcon',
  'RightNotOpenIcon',
  'RightOpenIcon',
  'SearchEditorNewIcon',
  'SelectIcon',
  'SessBrowserIcon',
  'SidebarMyCreationsIcon',
  'SidebarTemplateIcon',
  'SlackIcon',
  'SlidesIcon',
  'StepOnFillingIcon',
  'StepOnLineIcon',
  'SummaryIcon',
  'Switch2Icon',
  'SwitchIcon',
  'TSIcon',
  'TabletIcon',
  'TagsFullIcon',
  'TasksIcon',
  'TeamIcon',
  'TelegramIcon',
  'TemplateIcon',
  'TerminalBackendIcon',
  'TerminalFillingIcon',
  'TodoCurIcon',
  'TollsIcon',
  'UploadIcon',
  'UsageIcon',
  'UnionIcon',
  'Union1Icon',
  'Union2Icon',
  'Union3Icon',
  'Union4Icon',
  'Union5Icon',
  'Union6Icon',
  'VscodeIcon',
  'WorkflowIcon',
]);

function IconCard({ name, size = 24 }: { name: string; size?: number }) {
  const [copied, setCopied] = useState(false);
  const isUnused = unusedIconNames.has(name);
  const IconComponent = (Icons as Record<string, React.FC<{ size?: number; className?: string }>>)[
    name
  ];

  if (!IconComponent) return null;

  const importCode = `import { ${name} } from '@verdent/design/icons';`;
  const usageCode = `<${name} size={24} />`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(importCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  return (
    <div
      onClick={handleCopy}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '12px',
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        gap: '8px',
        cursor: 'pointer',
        transition: 'all 0.2s',
        backgroundColor: copied ? '#dcfce7' : isUnused ? '#f3f4f6' : 'transparent',
      }}
      title={`${isUnused ? 'Unused in production code\n\n' : ''}Click to copy:\n${importCode}\n\nUsage:\n${usageCode}`}
    >
      <IconComponent size={size} />
      <span
        style={{
          fontSize: '10px',
          color: copied ? '#16a34a' : '#6b7280',
          textAlign: 'center',
          wordBreak: 'break-all',
        }}
      >
        {copied ? 'Copied!' : name.replace('Icon', '')}
      </span>
    </div>
  );
}

function IconGrid({ iconNames, size = 24 }: { iconNames: string[]; size?: number }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
        gap: '16px',
      }}
    >
      {iconNames.map(name => (
        <IconCard key={name} name={name} size={size} />
      ))}
    </div>
  );
}

const meta: Meta = {
  title: 'Icons',
};

export default meta;
type Story = StoryObj;

function AllIconsWithSearch() {
  const [search, setSearch] = useState('');

  const fuzzyMatch = (text: string, pattern: string) => {
    const lowerText = text.toLowerCase();
    const lowerPattern = pattern.toLowerCase();
    let patternIdx = 0;
    for (let i = 0; i < lowerText.length && patternIdx < lowerPattern.length; i++) {
      if (lowerText[i] === lowerPattern[patternIdx]) {
        patternIdx++;
      }
    }
    return patternIdx === lowerPattern.length;
  };

  const filteredCategories = Object.entries(iconCategories)
    .map(([category, iconNames]) => {
      const filtered = search ? iconNames.filter(name => fuzzyMatch(name, search)) : iconNames;
      return [category, filtered] as [string, string[]];
    })
    .filter(([, iconNames]) => iconNames.length > 0);

  const totalCount = filteredCategories.reduce((sum, [, icons]) => sum + icons.length, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <input
          type='text'
          placeholder="Search icons... (supports fuzzy match, e.g. 'adico' matches 'AddIcon')"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            padding: '10px 14px',
            fontSize: '14px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            outline: 'none',
            width: '100%',
            maxWidth: '400px',
          }}
        />
        <p style={{ color: '#6b7280', fontSize: '14px', margin: 0 }}>
          {search
            ? `Found ${totalCount} icons`
            : 'Click any icon to copy import code · Gray background means unused in production code'}
        </p>
      </div>
      {filteredCategories.map(([category, iconNames]) => (
        <div key={category}>
          <h2
            style={{
              marginBottom: '16px',
              fontSize: '18px',
              fontWeight: 600,
              borderBottom: '1px solid #e5e7eb',
              paddingBottom: '8px',
            }}
          >
            {category} ({iconNames.length})
          </h2>
          <IconGrid iconNames={iconNames} />
        </div>
      ))}
      {filteredCategories.length === 0 && (
        <p style={{ color: '#9ca3af', fontSize: '14px' }}>No icons found matching "{search}"</p>
      )}
    </div>
  );
}

export const AllIcons: Story = {
  render: () => <AllIconsWithSearch />,
};

export const Dialog: Story = {
  render: () => <IconGrid iconNames={iconCategories.Dialog} />,
};

export const Layout: Story = {
  render: () => <IconGrid iconNames={iconCategories.Layout} />,
};

export const Arrow: Story = {
  render: () => <IconGrid iconNames={iconCategories.Arrow} />,
};

export const Action: Story = {
  render: () => <IconGrid iconNames={iconCategories.Action} />,
};

export const Select: Story = {
  render: () => <IconGrid iconNames={iconCategories.Select} />,
};

export const Hint: Story = {
  render: () => <IconGrid iconNames={iconCategories.Hint} />,
};

export const Info: Story = {
  render: () => <IconGrid iconNames={iconCategories.Info} />,
};

export const File: Story = {
  render: () => <IconGrid iconNames={iconCategories.File} />,
};

export const Misc: Story = {
  render: () => <IconGrid iconNames={iconCategories.Misc} />,
};

export const IM: Story = {
  render: () => <IconGrid iconNames={iconCategories.IM} />,
};

export const Model: Story = {
  render: () => <IconGrid iconNames={iconCategories.Model} />,
};

export const Session: Story = {
  render: () => <IconGrid iconNames={iconCategories.Session} />,
};

export const Logo: Story = {
  render: () => <IconGrid iconNames={iconCategories.Logo} />,
};

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h3 style={{ marginBottom: '12px' }}>Size: 16px</h3>
        <IconGrid iconNames={iconCategories.Dialog.slice(0, 6)} size={16} />
      </div>
      <div>
        <h3 style={{ marginBottom: '12px' }}>Size: 24px (default)</h3>
        <IconGrid iconNames={iconCategories.Dialog.slice(0, 6)} size={24} />
      </div>
      <div>
        <h3 style={{ marginBottom: '12px' }}>Size: 32px</h3>
        <IconGrid iconNames={iconCategories.Dialog.slice(0, 6)} size={32} />
      </div>
      <div>
        <h3 style={{ marginBottom: '12px' }}>Size: 48px</h3>
        <IconGrid iconNames={iconCategories.Dialog.slice(0, 6)} size={48} />
      </div>
    </div>
  ),
};
