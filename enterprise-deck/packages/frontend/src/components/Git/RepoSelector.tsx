import { Trans } from '@lingui/react/macro';
import { cn } from '@verdent/design';
import { ChevronRight, GitBranch } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import type { RepoNode } from '@verdent/shared';
import type { MultiRepoModel } from '../../models/MultiRepoModel';

const BADGE_STYLES =
  'flex items-center justify-center min-w-[14px] h-[14px] px-[2px] rounded-full bg-black dark:bg-white border border-white dark:border-black box-border text-[10px] font-semibold text-white dark:text-black leading-[4px] flex-shrink-0';

const formatBadgeCount = (count: number): string => (count > 99 ? '99+' : String(count));

export interface RepoSelectorProps {
  multiRepoModel: MultiRepoModel;
}

const RepoItem = observer(
  ({
    node,
    multiRepoModel,
    depth,
  }: {
    node: RepoNode;
    multiRepoModel: MultiRepoModel;
    depth: number;
  }) => {
    const isActive = node.gitRepoPath === multiRepoModel.activeGitRepoPath;
    const changeCount = multiRepoModel.getRepoTreeChangeCount(node.gitRepoPath);

    return (
      <>
        <div
          className={cn(
            'h-[28px] flex items-center gap-1.5 px-[9px] py-1 rounded-[4px] cursor-pointer transition-colors',
            isActive ? 'bg-clear-50 text-clear-900' : 'text-clear-700 hover:bg-clear-50',
          )}
          style={{ paddingLeft: 9 + depth * 14 }}
          onClick={() => multiRepoModel.selectRepo(node.gitRepoPath)}
        >
          <GitBranch className='w-3.5 h-3.5 flex-shrink-0 text-clear-500' />
          <span className='text-[13px] min-w-0 truncate flex-1'>{node.name}</span>
          {changeCount > 0 && <div className={BADGE_STYLES}>{formatBadgeCount(changeCount)}</div>}
        </div>
        {node.children.map(child => (
          <RepoItem
            key={child.gitRepoPath}
            node={child}
            multiRepoModel={multiRepoModel}
            depth={depth + 1}
          />
        ))}
      </>
    );
  },
);

export const RepoSelector = observer(({ multiRepoModel }: RepoSelectorProps) => {
  const [expanded, setExpanded] = useState(true);
  const rootNodes = multiRepoModel.repoTree.roots;

  return (
    <div className='py-0.5 px-[3.5px]'>
      <div
        className='h-[28px] flex items-center justify-between px-[9px] py-1 rounded-[4px] hover:bg-clear-50 cursor-pointer group transition-colors gap-1'
        onClick={() => setExpanded(prev => !prev)}
      >
        <div className='flex items-center gap-1 text-[13px] font-medium text-clear-700 min-w-0 flex-1'>
          <ChevronRight
            className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`}
          />
          <span className='min-w-0 truncate'>
            <Trans>Repository</Trans>
          </span>
        </div>
      </div>

      {expanded && (
        <div className='ml-[15px] border-l border-clear-100'>
          {rootNodes.map(node => (
            <RepoItem
              key={node.gitRepoPath}
              node={node}
              multiRepoModel={multiRepoModel}
              depth={0}
            />
          ))}
        </div>
      )}
    </div>
  );
});
