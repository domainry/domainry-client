import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Spinner, Tooltip } from '@verdent/design';
import {
  AddIcon,
  CloudIcon,
  Document3Icon,
  DocumentIcon,
  Folder1Icon,
  Folder2Icon,
  Folder3Icon,
  RobotIcon,
  SidebarSkillsIcon,
  TerminalIcon,
} from '@verdent/design/icons';
import clsx from 'clsx';
import { ChevronRight, Image, ListTodo } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { getFilenameHighlights, renderHighlightedText } from '@/components/renderHighlightText';
import { viewportStore } from '../../../utils/viewport';
import { FileIcon } from '../../FileIcon';
import { LeftEllipsis } from '../../LeftEllipsis';
import { Selector, SelectorItem, SelectorRef } from '../../Selector';
import { BuiltinSkillBadge } from '../../Skill/BuiltinSkillBadge';
import { BuiltinSubagentBadge } from '../../Subagent';
import { KnowledgeChildrenButton } from './KnowledgeChildrenButton';
import { MentionResult } from './MentionController';

const mentionTipTooltipClassNames = { base: '!z-[100003]' };

const getFilePathWithoutFilename = (filepath: string, filename: string): string => {
  if (filepath.endsWith(`/${filename}`)) {
    return filepath.slice(0, filepath.length - filename.length - 1);
  }
  if (filepath.endsWith(filename)) {
    return filepath.slice(0, filepath.length - filename.length);
  }
  return filepath;
};

interface FileDisplayProps {
  filename: string;
  filepath: string;
  isDirectory: boolean;
  highlights?: [number, number][];
}

const FileDisplay: React.FC<FileDisplayProps> = ({
  filename,
  filepath,
  isDirectory,
  highlights,
}) => {
  const fileIcon = <FileIcon path={filepath} isDirectory={isDirectory} size={14} />;

  const filenameHighlights = getFilenameHighlights(isDirectory, filepath, filename, highlights);

  const displayFilename = isDirectory ? filename.slice(0, -1) : filename;

  return (
    <div className='flex items-center space-x-2 min-w-0'>
      <div className='flex items-center flex-shrink-0'>{fileIcon}</div>
      <span className='font-normal flex-shrink-0'>
        {renderHighlightedText(displayFilename, filenameHighlights)}
        {isDirectory && (navigator.platform.startsWith('Win') ? '\\' : '/')}
      </span>
      <LeftEllipsis className='text-xs text-gray-500 flex-1 min-w-0 overflow-hidden whitespace-nowrap'>
        {getFilePathWithoutFilename(filepath, filename)}
      </LeftEllipsis>
    </div>
  );
};

const SubagentDisplay: React.FC<{
  name: string;
  highlights?: [number, number][];
  isInner?: true;
}> = ({ name, highlights, isInner }) => {
  return (
    <div className='flex items-center space-x-2 min-w-0'>
      <RobotIcon size={14} className='flex-shrink-0 text-black-clear-65-v2' />
      <span className='font-normal flex-grow-0 flex-shrink-1 truncate'>
        {renderHighlightedText(name, highlights)}
      </span>
      {isInner && <BuiltinSubagentBadge />}
    </div>
  );
};

const TaskDisplay: React.FC<{
  name: string;
}> = ({ name }) => {
  return (
    <div className='flex items-center min-w-0'>
      <span className='font-normal flex-grow-0 flex-shrink-1 truncate'>{name}</span>
    </div>
  );
};

const PlanDisplay: React.FC<{
  name: string;
  mtimeMs?: string;
}> = ({ name, mtimeMs }) => {
  return (
    <div className='flex items-center space-x-2 min-w-0'>
      <DocumentIcon size={14} className='flex-shrink-0' />
      <span className='font-normal flex-grow-0 flex-shrink-1 truncate'>
        {name}
        {mtimeMs ? mtimeMs : ''}
      </span>
    </div>
  );
};

const SkillDisplay: React.FC<{
  displayName: string;
  highlights?: [number, number][];
  isBuiltin?: boolean;
}> = ({ displayName, highlights, isBuiltin }) => {
  return (
    <div className='flex items-center space-x-2 min-w-0'>
      <SidebarSkillsIcon size={14} className='flex-shrink-0 text-black-clear-65-v2' />
      <span className='font-normal flex-grow-0 flex-shrink-1 truncate'>
        {renderHighlightedText(displayName, highlights)}
      </span>
      {isBuiltin && <BuiltinSkillBadge />}
    </div>
  );
};

const TerminalDisplay: React.FC<{
  name: string;
}> = ({ name }) => {
  return (
    <div className='flex items-center space-x-2 min-w-0'>
      <TerminalIcon size={14} className='text-clear-700 flex-shrink-0' />
      <span className='font-normal flex-grow-0 flex-shrink-1 truncate'>{name}</span>
    </div>
  );
};

const ProjectDisplay: React.FC<{
  name: string;
  source: 'local' | 'cloud';
  workspaceName?: string;
  workspaceType?: string;
  workspacePath?: string;
  hasChevron?: boolean;
}> = ({ name, source, workspaceName, workspaceType, workspacePath, hasChevron }) => {
  const workspaceLabel = workspaceType === 'base' ? 'Base' : workspaceName;
  const showWorkspaceInfo = !hasChevron && workspaceLabel;
  return (
    <div className='flex items-start gap-1 min-w-0'>
      {(
        <Folder2Icon size={14} className='flex-shrink-0 mt-[2px]' />
      )}
      <div className='flex-1 min-w-0'>
        <div className='flex items-center gap-1 min-w-0'>
          <span className='font-normal flex-shrink-1 truncate'>{name}</span>
          {showWorkspaceInfo && (
            <span className='text-black-clear-45-v2 flex-shrink-0'>{workspaceLabel}</span>
          )}
        </div>
        {workspacePath && (
          <div className='text-black-clear-45-v2 truncate text-[11px] leading-[14px]'>
            {workspacePath}
          </div>
        )}
      </div>
      {hasChevron && <ChevronRight size={14} className='text-clear-600 flex-none mt-[2px]' />}
    </div>
  );
};

const WorkspaceDisplay: React.FC<{
  name: string;
  type: string;
  source: 'local' | 'cloud';
}> = ({ name, type, source }) => {
  const isBase = type === 'base';
  return (
    <div className='flex items-center space-x-2 min-w-0'>
      {isBase ? (
        <Folder1Icon size={14} className='flex-shrink-0' />
      ) : (
        <Document3Icon size={14} className='flex-shrink-0' />
      )}
      <span className='font-normal flex-grow-0 flex-shrink-1 truncate'>
        {isBase ? 'Base' : name}
      </span>
    </div>
  );
};

const KnowledgeDisplay: React.FC<{
  title: string;
  kind: 'space' | 'folder' | 'document';
  hasChildren: boolean;
  onOpenChildren?: () => void;
  onBrowseTipChange: (open: boolean) => void;
}> = ({ title, kind, hasChildren, onOpenChildren, onBrowseTipChange }) => (
  <div className='flex items-center gap-2 min-w-0'>
    {kind === 'document' ? (
      <DocumentIcon size={14} className='flex-shrink-0 text-brand-500' />
    ) : (
      <Folder2Icon size={14} className='flex-shrink-0 text-brand-500' />
    )}
    <span className='font-normal flex-1 truncate'>{title}</span>
    {hasChildren && onOpenChildren && (
      <KnowledgeChildrenButton onOpen={onOpenChildren} onTipOpenChange={onBrowseTipChange} />
    )}
  </div>
);

const HoverPathTip: React.FC<{ display: React.ReactNode; tip: React.ReactNode }> = ({
  display,
  tip,
}) => {
  const [open, setOpen] = useState(false);
  return (
    <div onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <Tooltip
        content={tip}
        classNames={mentionTipTooltipClassNames}
        placement='right'
        isOpen={open}
        disableAnimation
        isKeyboardDismissDisabled
        triggerClassName='block w-full'
        style={{ zIndex: 100003 }}
      >
        {display}
      </Tooltip>
    </div>
  );
};

interface MentionListProps {
  items: MentionResult[];
  isLoading?: boolean;
  onSelect: (item: MentionResult) => void;
  onOpenKnowledgeChildren?: (item: Extract<MentionResult, { type: 'knowledge_scope' }>) => void;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  /**
   * Override the inner `<Selector>` container className. Default is a 240px fixed
   * width tailored for the desktop floating popover. Set to a full-width class
   * (e.g. `'min-h-[40px] w-full pt-[6px] pb-[2px]'`) when mounted inside a
   * mobile BottomSheet whose host already controls width.
   */
  containerClassName?: string;
}

export const MentionList = forwardRef<SelectorRef, MentionListProps>(
  (
    {
      items,
      isLoading = false,
      onSelect,
      onOpenKnowledgeChildren,
      header,
      footer,
      containerClassName,
    },
    ref,
  ) => {
    const [browseTipKey, setBrowseTipKey] = useState<string>();

    const renderFileOrSubagentItem = (item: MentionResult, isSelected: boolean) => {
      if (
        item.type !== 'fs' &&
        item.type !== 'subagent' &&
        item.type !== 'task' &&
        item.type !== 'plan' &&
        item.type !== 'skill' &&
        item.type !== 'terminal' &&
        item.type !== 'project' &&
        item.type !== 'workspace' &&
        item.type !== 'knowledge_scope'
      )
        return null;
      const tooltipContent = (
        <div
          className={clsx(
            'max-w-[288px] text-[11px] font-normal leading-4 text-black-clear-65-v2',
            item.type === 'fs' && 'break-all',
            item.type === 'plan' && '[overflow-wrap:anywhere]',
          )}
        >
          {item.type === 'fs' ? (
            renderHighlightedText(item.file.filepath, item.file.highlights)
          ) : item.type === 'subagent' ? (
            <div>{item.subagent.description}</div>
          ) : item.type === 'task' ? (
            <div>{item.task.name}</div>
          ) : item.type === 'plan' ? (
            <div>
              {item.plan.fullName}
              {item.plan.mtimeMs ? item.plan.mtimeMs : ''}
            </div>
          ) : item.type === 'skill' ? (
            <div>{item.skill.description}</div>
          ) : item.type === 'terminal' ? (
            <div>{item.terminal.name}</div>
          ) : item.type === 'project' ? (
            <div>{item.project.path}</div>
          ) : item.type === 'workspace' ? (
            <div>
              {item.workspace.projectName} - {item.workspace.name}
            </div>
          ) : item.type === 'knowledge_scope' ? (
            <div>{item.knowledge.breadcrumb.join(' / ')}</div>
          ) : null}
        </div>
      );

      const display = (
        <div onMouseDown={e => e.preventDefault()}>
          {item.type === 'fs' ? (
            <FileDisplay
              filename={item.file.filename}
              filepath={item.file.filepath}
              isDirectory={item.file.isDirectory ?? false}
              highlights={item.file.highlights}
            />
          ) : item.type === 'subagent' ? (
            <SubagentDisplay
              name={item.subagent.name}
              highlights={item.subagent.highlights}
              isInner={item.subagent.isInner}
            />
          ) : item.type === 'task' ? (
            <TaskDisplay name={item.task.name} />
          ) : item.type === 'plan' ? (
            <PlanDisplay name={item.plan.name} mtimeMs={item.plan.mtimeMs} />
          ) : item.type === 'skill' ? (
            <SkillDisplay
              displayName={item.skill.displayName}
              highlights={item.skill.highlights}
              isBuiltin={item.skill.isBuiltin}
            />
          ) : item.type === 'terminal' ? (
            <TerminalDisplay name={item.terminal.name} />
          ) : item.type === 'project' ? (
            <ProjectDisplay
              name={item.project.name}
              source={item.project.source}
              workspaceName={item.project.workspaces[0]?.name}
              workspaceType={item.project.workspaces[0]?.type}
              workspacePath={item.project.workspaces[0]?.path}
              hasChevron={item.project.workspaces.length > 1}
            />
          ) : item.type === 'workspace' ? (
            <WorkspaceDisplay
              name={item.workspace.name}
              type={item.workspace.type}
              source={item.workspace.source}
            />
          ) : item.type === 'knowledge_scope' ? (
            <KnowledgeDisplay
              title={item.knowledge.title}
              kind={item.knowledge.kind}
              hasChildren={item.knowledge.hasChildren}
              onOpenChildren={
                onOpenKnowledgeChildren ? () => onOpenKnowledgeChildren(item) : undefined
              }
              onBrowseTipChange={open => {
                setBrowseTipKey(current => {
                  if (open) return item.key;
                  return current === item.key ? undefined : current;
                });
              }}
            />
          ) : null}
        </div>
      );

      // Mobile: skip the right-side hover popover (it overflows narrow viewports).
      if (viewportStore.isMobile) {
        return display;
      }

      // Recent files: drive the path tip by real hover only, so it doesn't
      // auto-open on the default-selected item when the menu first appears.
      if (item.type === 'fs' && item.isRecent) {
        return <HoverPathTip display={display} tip={tooltipContent} />;
      }

      return (
        <Tooltip
          content={tooltipContent}
          classNames={mentionTipTooltipClassNames}
          placement='right'
          isOpen={isSelected && browseTipKey !== item.key}
          disableAnimation
          isKeyboardDismissDisabled
          triggerClassName='block w-full'
          style={{ zIndex: 100003 }}
        >
          {display}
        </Tooltip>
      );
    };

    const renderHomeItem = (item: MentionResult, _isSelected: boolean) => {
      if (item.type !== 'home') return null;
      const iconMap: Record<string, React.ReactNode> = {
        fs: <Folder2Icon size={14} />,
        subagent: <RobotIcon size={14} />,
        task: <ListTodo size={14} />,
        plan: <DocumentIcon size={14} />,
        skill: <SidebarSkillsIcon size={14} />,
        knowledge: <DocumentIcon size={14} />,
        terminal: <TerminalIcon size={14} />,
        project: <Folder2Icon size={14} />,
        'new-project': <Folder3Icon size={14} />,
      };
      return (
        <div className='flex items-center text-black-clear-85-v2'>
          <div className='flex-none'>{iconMap[item.option.key]}</div>
          <div className='mx-1 flex-auto'>{item.option.title}</div>
          <ChevronRight size={14} className='text-clear-600 flex-none' />
        </div>
      );
    };

    const renderDividerItem = (item: MentionResult) => {
      if (item.type !== 'divider') return null;
      return <div className='h-0 w-full border-t-[0.5px] border-black-clear-6-v2 my-[2px]' />;
    };

    const renderCustomItem = (item: MentionResult) => {
      if (item.type !== 'custom') return null;
      return <>{item.content}</>;
    };

    const renderActionItem = (item: MentionResult) => {
      if (item.type !== 'action') return null;
      const actionIconMap: Record<string, React.ReactNode> = {
        'create-image': <Image size={14} />,
        'open-project': <Folder2Icon size={14} />,
        'create-cloud-project': <CloudIcon size={14} />,
      };
      const icon = actionIconMap[item.action.id] ?? <AddIcon size={14} />;
      return (
        <div className='flex items-center text-black-clear-85-v2'>
          <div className='flex-none'>{icon}</div>
          <div className='mx-1 shrink-0 whitespace-nowrap'>{item.action.title}</div>
          {item.action.id === 'create-cloud-project' && (
            <span className='ml-1 shrink-0 whitespace-nowrap rounded-[4px] bg-black-clear-4-v2 px-[6px] py-[2px] text-[11px] font-normal leading-4 text-black-clear-65-v2'>
              <Trans>Publish Anytime</Trans>
            </span>
          )}
        </div>
      );
    };

    let lastFsIndex = -1;
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i].type === 'fs') {
        lastFsIndex = i;
        break;
      }
    }

    const wrapLastFs = (item: MentionResult, node: React.ReactNode) => {
      const isLastFs =
        item.type === 'fs' && items.indexOf(item) === lastFsIndex && lastFsIndex < items.length - 1;
      return isLastFs ? (
        <div className='border-b-[0.5px] border-black-clear-6-v2 pb-[2px] mb-[2px]'>{node}</div>
      ) : (
        node
      );
    };

    const renderItem = (item: MentionResult, isSelected: boolean) => {
      if (item.type === 'divider') {
        return renderDividerItem(item);
      }
      if (item.type === 'custom') {
        return renderCustomItem(item);
      }
      if (item.type === 'action') {
        return (
          <SelectorItem
            active={isSelected}
            disabled={item.disabled}
            disabledReason={item.disabledReason}
            className='min-h-[30px] !px-[6px] !py-[3px] text-[12px] leading-[18px]'
          >
            {renderActionItem(item)}
          </SelectorItem>
        );
      }
      if (
        item.type === 'fs' ||
        item.type === 'subagent' ||
        item.type === 'task' ||
        item.type === 'plan' ||
        item.type === 'skill' ||
        item.type === 'terminal' ||
        item.type === 'project' ||
        item.type === 'workspace' ||
        item.type === 'knowledge_scope'
      ) {
        return wrapLastFs(
          item,
          <SelectorItem
            active={isSelected}
            disabled={item.disabled}
            disabledReason={item.disabledReason}
            className='min-h-[30px] !px-[6px] !py-[3px] text-[12px] leading-[18px]'
          >
            {renderFileOrSubagentItem(item, isSelected)}
          </SelectorItem>,
        );
      }
      return (
        <SelectorItem
          active={isSelected}
          disabled={item.disabled}
          disabledReason={item.disabledReason}
          className='min-h-[30px] !px-[6px] !py-[3px] text-[12px] leading-[18px]'
        >
          {renderHomeItem(item, isSelected)}
        </SelectorItem>
      );
    };

    const customLoadingMessage = (
      <div className='flex items-center justify-center space-x-2'>
        <Spinner size='sm' />
      </div>
    );

    return (
      <Selector<MentionResult>
        ref={ref}
        onSelect={onSelect}
        renderItem={renderItem}
        items={items}
        ariaLabel={t`File mentions`}
        isLoading={isLoading}
        loadingDelay={0}
        loadingMessage={customLoadingMessage}
        emptyMessage={t`No available options`}
        classNames={{
          container:
            containerClassName ??
            'min-h-[40px] w-[240px] p-[6px] !rounded-[12px] !shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]',
          contentWrapper: 'py-0',
          emptyState: 'px-[6px]',
        }}
        itemWrapperClassName='m-0'
        renderHeader={() => header}
        renderFooter={() => footer}
      />
    );
  },
);

MentionList.displayName = 'MentionList';
