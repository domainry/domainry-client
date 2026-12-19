import { t } from '@lingui/core/macro';
import { DocumentIcon, EarthIcon, Folder2Icon, ImageIcon } from '@verdent/design/icons';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { openArtifact } from '@/components/ManagerTabs/artifactOpen';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import type { ProjectRef } from '@/models/projectSource';
import type { WorkspaceModel } from '@/models/WorkspaceModel';

import { logConvFinish } from '../../MessageList/assistant-message/logConvFinish';
import { CreationListItemCard } from './CreationListItemCard';
import type { CreationItem, FileCreationItem, UrlCreationItem } from './parseCreationPaths';
import { isUrlCreationItem } from './parseCreationPaths';

interface MyCreationsCardProps {
  items: CreationItem[];
  workspace?: WorkspaceModel | null;
  openDetail?: (route: 'extension-browser', params: { url: string; nonce: number }) => void;
  onOpenFile?: (item: FileCreationItem) => void;
}

function getFileName(filePath: string): string {
  return filePath.split('/').filter(Boolean).pop() ?? filePath;
}

function getFileExt(filePath: string): string {
  const name = getFileName(filePath);
  if (!name.includes('.')) return '';
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function isHtmlFile(item: FileCreationItem): boolean {
  const ext = getFileExt(item.path);
  return ext === 'html' || ext === 'htm';
}

function getSubtitle(item: FileCreationItem): string {
  if (item.isDirectory) return item.category;
  if (item.category === 'Websites') return item.path;
  const ext = getFileExt(item.path);
  if (ext === 'md') return 'Markdown';
  return ext || item.category;
}

function getFileUrlDisplayPath(url: URL): string {
  let pathname = url.pathname;
  try {
    pathname = decodeURI(pathname);
  } catch {
    // Keep URL pathname as-is.
  }
  if (/^\/[a-zA-Z]:\//.test(pathname)) return pathname.slice(1);
  if (!url.hostname) return pathname;
  return `//${url.hostname}${pathname}`;
}

function getUrlTitle(item: UrlCreationItem): string {
  if (item.title) return item.title;
  try {
    const parsed = new URL(item.url);
    if (parsed.protocol === 'file:') return getFileUrlDisplayPath(parsed);
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.hostname}${pathname}`;
  } catch {
    return item.url;
  }
}

function resolveUrlCreationProjectRef(
  item: UrlCreationItem,
  context: ReturnType<typeof useChatMessageContext>,
): ProjectRef | undefined {
  return context.project?.ref;
}

export function MyCreationsCard({
  items,
  workspace,
  openDetail,
  onOpenFile,
}: MyCreationsCardProps) {
  const context = useChatMessageContext();
  const { session, project } = context;
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return null;
  const MAX_COLLAPSED = 3;
  const hasMore = items.length > MAX_COLLAPSED;
  const visibleItems = hasMore && !expanded ? items.slice(0, MAX_COLLAPSED) : items;
  const hiddenCount = items.length - MAX_COLLAPSED;
  const logOpenResultDoc = () => {
    void logConvFinish('open_result_doc', { session, project, workspace: workspace ?? undefined });
  };
  const getOpenActionProps = (item: CreationItem) => {
    if (item.category === 'Websites') {
      return {
        actionLabel: t`Preview`,
        showActionIcon: false,
      };
    }
    if (!isUrlCreationItem(item) && getFileExt(item.path) === 'md') {
      return {
        hoverLabel: t`Open Markdown`,
      };
    }
    return undefined;
  };
  const handleOpenFile = (item: FileCreationItem) => {
    logOpenResultDoc();
    if (onOpenFile) {
      onOpenFile(item);
      return;
    }
    const artifactItem = {
      filePath: item.path,
      taskSessionId: session?.id ?? '',
      isDirectory: item.isDirectory,
    };

    openArtifact({
      item: artifactItem,
      fallbackWorkspace: workspace ?? project.activeWorkspace ?? project.workspaces?.[0],
      openInProjectWorkspace: !context.managerMode,
      openDetail,
    });
  };

  const handleOpenUrl = (item: UrlCreationItem) => {
    logOpenResultDoc();
    const projectRef = resolveUrlCreationProjectRef(item, context);
    (context.openUrlPreview ?? openUrlInPreview)({
      url: item.url,
      title: item.title,
      routes: item.routes,
      projectRef,
    });
  };

  const content = (
    <div className='flex flex-col gap-2'>
      <div className='overflow-hidden rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'>
        {visibleItems.map((sourceItem, index) => {
          const item = sourceItem;
          const divider = index > 0 ? 'border-t-[0.5px] border-border-clear-10-6-v2' : '';
          if (isUrlCreationItem(item)) {
            return (
              <div key={`url:${item.url}`} className={divider}>
                <CreationListItemCard
                  bordered={false}
                  icon={<EarthIcon size={20} className='text-black-clear-65-v2' />}
                  title={getUrlTitle(item)}
                  subtitle={item.url}
                  {...getOpenActionProps(item)}
                  onOpen={() => handleOpenUrl(item)}
                />
              </div>
            );
          }

          return (
            <div key={`${item.category}:${item.path}`} className={divider}>
              <CreationListItemCard
                bordered={false}
                icon={
                  item.isDirectory ? (
                    <Folder2Icon size={20} className='text-black-clear-65-v2' />
                  ) : isHtmlFile(item) ? (
                    <EarthIcon size={20} className='text-black-clear-65-v2' />
                  ) : item.category === 'Images' ? (
                    <ImageIcon size={20} className='text-black-clear-65-v2' />
                  ) : (
                    <DocumentIcon size={20} className='text-black-clear-65-v2' />
                  )
                }
                title={getFileName(item.path)}
                subtitle={getSubtitle(item)}
                {...getOpenActionProps(item)}
                onOpen={() => handleOpenFile(item)}
              />
            </div>
          );
        })}
        {hasMore ? (
          <button
            type='button'
            className='flex w-full items-center justify-center gap-1 border-t-[0.5px] border-border-clear-10-6-v2 py-2 text-xs text-black-clear-40-v2 transition-colors hover:text-black-clear-60-v2'
            onClick={() => setExpanded(prev => !prev)}
          >
            {expanded ? t`Show less` : t`Show ${hiddenCount} more`}
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        ) : null}
      </div>
    </div>
  );

  return content;
}
