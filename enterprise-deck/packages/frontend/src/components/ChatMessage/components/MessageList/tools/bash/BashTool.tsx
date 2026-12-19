import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ArrowDownAIcon, GitMergeIcon, SearchIcon, TerminalIcon } from '@verdent/design/icons';
import React from 'react';

import { CopyButton } from '@/components/CopyButton';
import ShinyText from '@/components/ShinyText';
import { ToolIcon } from '@/components/ToolIcon/ToolIcon';
import { explainSearchPattern, formatSearchActivity } from '@/utils/searchPatternExplain';
import { classifyShellActions, type ShellActivityAction } from '@/utils/shellCommandExplain';
import { StatusIndicator } from '../../common';
import { ExpandableWithHeader } from '../../common/ExpandableWithHeader';
import type { ToolPropsForName } from '../../hooks/helpers';
import { useOpenToolFile } from '../../hooks/useOpenToolFile';
import { useRelativeFilePath } from '../../hooks/useRelativeFilePath';
import {
  Container,
  FoldIcon,
  FoldText,
  FoldWrapper,
  Header,
  IconSection,
  InnerContainer,
  ResultText,
  ResultWrapper,
  StatusSection,
  SummaryFileLink,
  SummaryLabel,
  SummaryRow,
  TerminalContent,
  TerminalResult,
  Token,
} from './BashTool.styles';
import { parseCommand } from './bash-parse-utils';

const MAX_HEIGHT = 82;
const ignoreExpandChange = () => {};

interface BashToolProps extends ToolPropsForName<'bash'> {
  hideCopyButton?: boolean;
}

interface BashToolCardProps extends BashToolProps {
  hideCommand?: boolean;
}

const getBashStatusLabel = (toolStatus: string) => {
  if (toolStatus === 'calling' || toolStatus === 'streaming') {
    return t`Bash running…`;
  }

  if (toolStatus === 'error') {
    return t`Bash failed`;
  }

  return t`Bash completed`;
};

type BashActivityIcon = 'read' | 'search' | 'list' | 'git' | 'command';

type BashExplorationItem =
  | { kind: 'read'; target?: string }
  | {
      kind: 'activity';
      icon: Extract<BashActivityIcon, 'read' | 'search' | 'list' | 'git'>;
      label: string;
    };

interface BashActivityPresentation {
  icon: BashActivityIcon;
  label: string;
  items: BashExplorationItem[];
  failed: boolean;
  isExploration: boolean;
}

function isOpenableReadTarget(target: string | undefined): target is string {
  return Boolean(target && !/[\n\r,$*?[\]{}]/.test(target));
}

function formatSearchAction(
  action: Extract<ShellActivityAction, { kind: 'search' }>,
  isLoading: boolean,
  locale: string,
): string {
  return formatSearchActivity(
    explainSearchPattern(action.query, 'auto'),
    isLoading ? 'loading' : 'success',
    locale,
  );
}

function formatListFilesAction(
  action: Extract<ShellActivityAction, { kind: 'listFiles' }>,
  isLoading: boolean,
): string {
  if (!action.target) return isLoading ? t`Listing files…` : t`Listed files`;
  const directoryName = action.target
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .at(-1);
  if (!directoryName) return isLoading ? t`Listing files…` : t`Listed files`;
  return isLoading ? t`Listing files in ${directoryName}…` : t`Listed files in ${directoryName}`;
}

function formatGitAction(
  action: Extract<ShellActivityAction, { kind: 'git' }>,
  isLoading: boolean,
): string {
  switch (action.operation) {
    case 'status':
      return isLoading ? t`Checking repository status…` : t`Checked repository status`;
    case 'diff':
      return isLoading ? t`Viewing code changes…` : t`Viewed code changes`;
    case 'history':
      return isLoading ? t`Viewing commit history…` : t`Viewed commit history`;
    case 'show':
      return isLoading ? t`Viewing commit details…` : t`Viewed commit details`;
    case 'blame':
      return isLoading ? t`Checking who changed each line…` : t`Checked who changed each line`;
    case 'listBranches':
      return isLoading ? t`Listing branches…` : t`Listed branches`;
    case 'createBranch':
      return isLoading ? t`Creating a branch…` : t`Created a branch`;
    case 'deleteBranch':
      return isLoading ? t`Deleting a branch…` : t`Deleted a branch`;
    case 'renameBranch':
      return isLoading ? t`Renaming a branch…` : t`Renamed a branch`;
    case 'switchBranch':
      return isLoading ? t`Switching branches…` : t`Switched branches`;
    case 'createAndSwitchBranch':
      return isLoading ? t`Creating and switching branches…` : t`Created and switched branches`;
    case 'stageChanges':
      return isLoading ? t`Staging changes…` : t`Staged changes`;
    case 'commit':
      return isLoading ? t`Creating a commit…` : t`Created a commit`;
    case 'push':
      return isLoading ? t`Pushing commits…` : t`Pushed commits`;
    case 'pull':
      return isLoading ? t`Pulling changes…` : t`Pulled changes`;
    case 'fetch':
      return isLoading ? t`Fetching remote changes…` : t`Fetched remote changes`;
    case 'clone':
      return isLoading ? t`Cloning a repository…` : t`Cloned a repository`;
    case 'init':
      return isLoading ? t`Creating a repository…` : t`Created a repository`;
    case 'merge':
      return isLoading ? t`Merging branches…` : t`Merged branches`;
    case 'rebase':
      return isLoading ? t`Reorganizing commit history…` : t`Reorganized commit history`;
    case 'cherryPick':
      return isLoading ? t`Applying selected commits…` : t`Applied selected commits`;
    case 'revert':
      return isLoading ? t`Reverting a commit…` : t`Reverted a commit`;
    case 'restore':
      return isLoading ? t`Restoring files…` : t`Restored files`;
    case 'reset':
      return isLoading ? t`Resetting changes…` : t`Reset changes`;
    case 'clean':
      return isLoading ? t`Removing untracked files…` : t`Removed untracked files`;
    case 'removeFiles':
      return isLoading ? t`Removing tracked files…` : t`Removed tracked files`;
    case 'moveFiles':
      return isLoading ? t`Moving files…` : t`Moved files`;
    case 'stashSave':
      return isLoading ? t`Saving changes for later…` : t`Saved changes for later`;
    case 'stashList':
      return isLoading ? t`Viewing saved changes…` : t`Viewed saved changes`;
    case 'stashRestore':
      return isLoading ? t`Restoring saved changes…` : t`Restored saved changes`;
    case 'stashDelete':
      return isLoading ? t`Deleting saved changes…` : t`Deleted saved changes`;
    case 'tagList':
      return isLoading ? t`Listing version tags…` : t`Listed version tags`;
    case 'tagCreate':
      return isLoading ? t`Creating a version tag…` : t`Created a version tag`;
    case 'tagDelete':
      return isLoading ? t`Deleting a version tag…` : t`Deleted a version tag`;
    case 'remoteList':
      return isLoading ? t`Viewing remote repositories…` : t`Viewed remote repositories`;
    case 'remoteAdd':
      return isLoading ? t`Adding a remote repository…` : t`Added a remote repository`;
    case 'remoteRemove':
      return isLoading ? t`Removing a remote repository…` : t`Removed a remote repository`;
    case 'remoteUpdate':
      return isLoading ? t`Updating remote repositories…` : t`Updated remote repositories`;
    case 'worktreeList':
      return isLoading ? t`Listing linked work folders…` : t`Listed linked work folders`;
    case 'worktreeAdd':
      return isLoading ? t`Adding a linked work folder…` : t`Added a linked work folder`;
    case 'worktreeRemove':
      return isLoading ? t`Removing linked work folders…` : t`Removed linked work folders`;
    case 'worktreeUpdate':
      return isLoading ? t`Updating linked work folders…` : t`Updated linked work folders`;
    case 'submoduleList':
      return isLoading ? t`Viewing linked repositories…` : t`Viewed linked repositories`;
    case 'submoduleAdd':
      return isLoading ? t`Adding a linked repository…` : t`Added a linked repository`;
    case 'submoduleUpdate':
      return isLoading ? t`Updating linked repositories…` : t`Updated linked repositories`;
    case 'submoduleConfigure':
      return isLoading ? t`Configuring linked repositories…` : t`Configured linked repositories`;
    case 'configView':
      return isLoading ? t`Viewing repository settings…` : t`Viewed repository settings`;
    case 'configUpdate':
      return isLoading ? t`Updating repository settings…` : t`Updated repository settings`;
    case 'bisect':
      return isLoading
        ? t`Locating the commit that caused a problem…`
        : t`Located the commit that caused a problem`;
    case 'archive':
      return isLoading ? t`Creating a repository archive…` : t`Created a repository archive`;
    case 'repositoryInfo':
      return isLoading
        ? t`Inspecting repository information…`
        : t`Inspected repository information`;
    case 'maintenance':
      return isLoading
        ? t`Checking and optimizing the repository…`
        : t`Checked and optimized the repository`;
  }
}

function getExplorationItems(
  actions: ShellActivityAction[],
  isLoading: boolean,
  locale: string,
): BashExplorationItem[] {
  const items: BashExplorationItem[] = [];
  const seenReadTargets = new Set<string>();

  for (const action of actions) {
    if (action.kind === 'read') {
      const targets = action.target
        ? action.target
            .split(',')
            .map(target => target.trim())
            .filter(Boolean)
        : [];
      if (targets.length === 0) {
        items.push({
          kind: 'activity',
          icon: 'read',
          label: isLoading ? t`Viewing files…` : t`Viewed files`,
        });
        continue;
      }
      for (const target of targets) {
        if (seenReadTargets.has(target)) continue;
        seenReadTargets.add(target);
        items.push({ kind: 'read', target });
      }
      continue;
    }
    if (action.kind === 'search') {
      items.push({
        kind: 'activity',
        icon: 'search',
        label: formatSearchAction(action, isLoading, locale),
      });
      continue;
    }
    if (action.kind === 'listFiles') {
      items.push({
        kind: 'activity',
        icon: 'list',
        label: formatListFilesAction(action, isLoading),
      });
      continue;
    }
    if (action.kind === 'git') {
      items.push({
        kind: 'activity',
        icon: 'git',
        label: formatGitAction(action, isLoading),
      });
    }
  }

  return items;
}

function getBashActivityPresentation(
  command: string,
  isLoading: boolean,
  isError: boolean,
  locale: string,
): BashActivityPresentation | null {
  const actions = classifyShellActions(command);

  const explorationActions = actions.filter(
    action =>
      action.kind === 'read' ||
      action.kind === 'search' ||
      action.kind === 'listFiles' ||
      action.kind === 'git',
  );
  if (explorationActions.length > 0) {
    const onlyReads = explorationActions.every(action => action.kind === 'read');
    const items = getExplorationItems(explorationActions, isLoading, locale);
    const icon: BashActivityIcon = onlyReads ? 'read' : 'search';

    return {
      icon,
      label: '',
      items,
      failed: isError,
      isExploration: true,
    };
  }

  return {
    icon: 'command',
    label: isLoading ? t`Running a command…` : t`Ran a command`,
    items: [],
    failed: isError,
    isExploration: false,
  };
}

function BashActivityIconView({ icon }: { icon: BashActivityIcon }) {
  if (icon === 'read') return <ToolIcon toolName='file_read' className='h-3.5 w-3.5' />;
  if (icon === 'search') return <SearchIcon className='h-3 w-3' />;
  if (icon === 'list') return <ToolIcon toolName='list_dir' className='h-3.5 w-3.5' />;
  if (icon === 'git') return <GitMergeIcon size={14} />;
  return <TerminalIcon className='h-3 w-3' />;
}

const BashSemanticActivityItem: React.FC<{
  icon: Extract<BashActivityIcon, 'read' | 'search' | 'list' | 'git'>;
  label: string;
  isLoading: boolean;
  failed: boolean;
}> = React.memo(({ icon, label, isLoading, failed }) => (
  <ExpandableWithHeader
    defaultIcon={<BashActivityIconView icon={icon} />}
    renderLabel={() => (
      <SummaryRow>
        <SummaryLabel>{isLoading ? <ShinyText>{label}</ShinyText> : label}</SummaryLabel>
        {failed && <SummaryLabel>· {t`Failed`}</SummaryLabel>}
      </SummaryRow>
    )}
    disabled
    expanded={false}
    onExpandChange={ignoreExpandChange}
  />
));

const BashReadActivityItem: React.FC<{
  target: string;
  isLoading: boolean;
  failed: boolean;
}> = React.memo(({ target, isLoading, failed }) => {
  const openableTarget = isOpenableReadTarget(target) ? target : undefined;
  const targetLabel = useRelativeFilePath(target, isLoading);
  const { canOpenFile, openFile } = useOpenToolFile(openableTarget);

  const handleOpen = React.useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      void openFile();
    },
    [openFile],
  );

  return (
    <ExpandableWithHeader
      defaultIcon={<BashActivityIconView icon='read' />}
      renderLabel={() => (
        <SummaryRow>
          <SummaryFileLink
            $clickable={canOpenFile}
            title={targetLabel}
            onClick={canOpenFile ? handleOpen : undefined}
          >
            {isLoading ? <ShinyText>{targetLabel}</ShinyText> : targetLabel}
          </SummaryFileLink>
          {failed && <SummaryLabel>· {t`Failed`}</SummaryLabel>}
        </SummaryRow>
      )}
      disabled
      expanded={false}
      onExpandChange={ignoreExpandChange}
    />
  );
});

export const BashToolCard: React.FC<BashToolCardProps> = React.memo(
  ({ tool, hideCopyButton, hideCommand = false }) => {
    useLingui();
    const command = tool.toolInput?.command;
    const result = tool.toolResult;
    const isError = tool.toolStatus === 'error';
    const isLoading = tool.toolStatus === 'calling' || tool.toolStatus === 'streaming';

    const [isExpanded, setIsExpanded] = React.useState(false);
    const [needsFold, setNeedsFold] = React.useState(false);
    const resultRef = React.useRef<HTMLDivElement>(null);

    const commandTokens = React.useMemo(() => {
      if (!command || hideCommand) return [];
      return parseCommand(command);
    }, [command, hideCommand]);
    const isSingleLine = !commandTokens.some(token => token.type === 'newline');

    React.useEffect(() => {
      if (resultRef.current && result) {
        const scrollHeight = resultRef.current.scrollHeight;
        setNeedsFold(scrollHeight > MAX_HEIGHT);
      }
    }, [result]);

    const handleToggleExpand = React.useCallback(() => {
      setIsExpanded(prev => !prev);
    }, []);

    if (!command) {
      return null;
    }

    return (
      <Container data-text-selectable='true'>
        <InnerContainer>
          <Header $isSingleLine={isSingleLine}>
            {!hideCommand && (
              <>
                <IconSection $isSingleLine={isSingleLine}>
                  <TerminalIcon className='h-4 w-4' />
                </IconSection>
                <TerminalContent>
                  {commandTokens.map((token, index) =>
                    token.type === 'newline' ? (
                      <br key={index} />
                    ) : token.type === 'whitespace' ? (
                      <span key={index}>{token.text}</span>
                    ) : (
                      <Token key={index} tokenType={token.type}>
                        {token.text}
                      </Token>
                    ),
                  )}
                </TerminalContent>
              </>
            )}
            {hideCommand && (
              <SummaryLabel>
                {isLoading ? (
                  <ShinyText>{getBashStatusLabel(tool.toolStatus)}</ShinyText>
                ) : (
                  getBashStatusLabel(tool.toolStatus)
                )}
              </SummaryLabel>
            )}
            <StatusSection $isSingleLine={isSingleLine}>
              {!isLoading && <StatusIndicator isError={isError} />}
              {!hideCopyButton && tool.toolStatus !== 'streaming' && (
                <CopyButton
                  text={command}
                  className='text-black-clear-65-v2'
                  tooltip={t`Copy command`}
                  size={24}
                />
              )}
            </StatusSection>
          </Header>
          {result && (
            <ResultWrapper needsFold={needsFold} isExpanded={isExpanded}>
              <TerminalResult ref={resultRef} isExpanded={isExpanded}>
                <ResultText>{result}</ResultText>
              </TerminalResult>
              {needsFold && (
                <FoldWrapper
                  data-readonly-feed-interaction='allow'
                  onClick={handleToggleExpand}
                >
                  <FoldText>
                    {isExpanded ? t`Collapse` : t`Expand`}
                    <FoldIcon isExpanded={isExpanded}>
                      <ArrowDownAIcon size={14} />
                    </FoldIcon>
                  </FoldText>
                </FoldWrapper>
              )}
            </ResultWrapper>
          )}
        </InnerContainer>
      </Container>
    );
  },
);

const BashTool: React.FC<BashToolProps> = React.memo(({ tool }) => {
  const { i18n } = useLingui();
  const command = tool.toolInput?.command;
  const isLoading = tool.toolStatus === 'calling' || tool.toolStatus === 'streaming';
  const isError = tool.toolStatus === 'error';
  const [expanded, setExpanded] = React.useState(false);
  const activityPresentation = React.useMemo(
    () => (command ? getBashActivityPresentation(command, isLoading, isError, i18n.locale) : null),
    [command, i18n.locale, isError, isLoading],
  );
  if (!command) {
    return null;
  }

  if (activityPresentation?.isExploration) {
    return (
      <div
        data-testid='bash-activity-list'
        className='flex flex-col'
        style={{ gap: 'var(--tool-row-item-gap, 8px)' }}
      >
        {activityPresentation.items.map((item, index) => {
          const failed =
            activityPresentation.failed && index === activityPresentation.items.length - 1;
          return item.kind === 'read' && item.target ? (
            <BashReadActivityItem
              key={`read-${item.target}`}
              target={item.target}
              isLoading={isLoading}
              failed={failed}
            />
          ) : item.kind === 'activity' ? (
            <BashSemanticActivityItem
              key={`${item.icon}-${index}`}
              icon={item.icon}
              label={item.label}
              isLoading={isLoading}
              failed={failed}
            />
          ) : null;
        })}
      </div>
    );
  }

  return (
    <ExpandableWithHeader
      defaultIcon={<BashActivityIconView icon={activityPresentation?.icon ?? 'command'} />}
      renderLabel={() => {
        const label = activityPresentation?.label ?? getBashStatusLabel(tool.toolStatus);
        return (
          <SummaryRow>
            <SummaryLabel>{isLoading ? <ShinyText>{label}</ShinyText> : label}</SummaryLabel>
            {activityPresentation?.failed && <SummaryLabel>· {t`Failed`}</SummaryLabel>}
          </SummaryRow>
        );
      }}
      expanded={expanded}
      onExpandChange={setExpanded}
    >
      <div className='mt-2'>
        <BashToolCard tool={tool} />
      </div>
    </ExpandableWithHeader>
  );
});

export default BashTool;
