import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { cn, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design';
import { PRESENTATION_EXTENSIONS, isPresentationExtension } from '@verdent/shared/utils';
import {
  ArrowDownAIcon,
  ArtifactsIcon,
  CheckIcon,
  ExpandLargeWindowIcon,
  Folder2Icon,
  SearchIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef, useState } from 'react';
import dataIcon from '@/assets/my-creations/Excel.png';
import folderIcon from '@/assets/my-creations/Floder.png';
import htmlIcon from '@/assets/my-creations/html.png';
import mdIcon from '@/assets/my-creations/MD.png';
import pdfIcon from '@/assets/my-creations/pdf.png';
import pptIcon from '@/assets/my-creations/pptx.png';
import wordIcon from '@/assets/my-creations/word.png';
import zipIcon from '@/assets/my-creations/zip.png';
import { appViewModel } from '@/components/AppViewModel';
import { useImagePreviewUrl } from '@/components/ChatMessage/components/cards/MyCreationsCard/useImagePreviewUrl';
import { appController } from '@/models/AppController';
import { resolveManagerTaskSnapshot } from '@/models/managerTaskUtils';
import { ipcService } from '@/services/IPCService';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '../../../../services/TelemetryService';

import { downloadArtifactToLocal, openArtifact } from '../../../ManagerTabs/artifactOpen';
import {
  type ArtifactItem,
  findArtifactProject,
  findProjectByFilePath,
  getArtifactFileExt,
  getArtifactFileName,
  resolveArtifactFilePath,
  resolveManagerSessionName,
} from '../../../ManagerTabs/artifactUtils';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';

const TYPE_CATEGORIES: { value: string; label: () => string; exts: readonly string[] }[] = [
  { value: 'websites', label: () => t`Websites`, exts: ['html', 'htm'] },
  {
    value: 'documents',
    label: () => t`Documents`,
    exts: ['md', 'pdf', 'docx', 'doc', ...PRESENTATION_EXTENSIONS],
  },
  { value: 'data', label: () => t`Data`, exts: ['xlsx', 'xls', 'xlsm', 'csv'] },
  {
    value: 'images',
    label: () => t`Images`,
    exts: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'],
  },
  { value: 'files', label: () => t`Files`, exts: ['zip'] },
];

const TYPE_BY_VALUE = new Map(TYPE_CATEGORIES.map(c => [c.value, c]));
const DISPLAYED_ARTIFACT_EXTS = new Set<string>(TYPE_CATEGORIES.flatMap(c => c.exts));

type DisplayRow = { kind: 'artifact'; ts: number; item: ArtifactItem };

type ArtifactsViewSize = 'sm' | 'lg';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico']);
const ARTIFACT_PAGE_SIZE = 50;
function getExt(filePath: string): string {
  return getArtifactFileExt(filePath);
}

function getFileName(filePath: string): string {
  return getArtifactFileName(filePath);
}

function getArtifactIcon(filePath: string): string {
  const ext = getExt(filePath);
  if (ext === 'html' || ext === 'htm') return htmlIcon;
  if (ext === 'pdf') return pdfIcon;
  if (ext === 'md') return mdIcon;
  if (ext === 'doc' || ext === 'docx') return wordIcon;
  if (isPresentationExtension(ext)) return pptIcon;
  if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm' || ext === 'csv') return dataIcon;
  if (ext === 'zip') return zipIcon;
  return folderIcon;
}

function isImageArtifact(filePath: string): boolean {
  return IMAGE_EXTS.has(getExt(filePath));
}

function useArtifactsViewSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ArtifactsViewSize>('lg');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const update = (width: number) => setSize(width >= 640 ? 'lg' : 'sm');

    update(el.clientWidth);
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) update(entry.contentRect.width);
    });
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  return { ref, size, isSmall: size === 'sm' };
}

function ArtifactThumb({ item }: { item: ArtifactItem }) {
  const fullPath = resolveArtifactFilePath(item);
  const previewUrl = useImagePreviewUrl(fullPath, !item.isDirectory && isImageArtifact(fullPath));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [previewUrl]);

  if (!previewUrl) {
    return <img src={getArtifactIcon(fullPath)} alt='' className='size-7' />;
  }

  return (
    <>
      {!loaded && <img src={getArtifactIcon(fullPath)} alt='' className='size-7' />}
      <span className={cn('block size-7 p-1', !loaded && 'hidden')}>
        <img
          src={previewUrl}
          alt=''
          className='size-full rounded-[4px] object-cover'
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(false)}
        />
      </span>
    </>
  );
}

export const ArtifactsView: MainRouteView<'artifacts'> = observer(({ model }) => {
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [jsonlArtifacts, setJsonlArtifacts] = useState<ArtifactItem[]>([]);
  const [isLoadingJsonlArtifacts, setIsLoadingJsonlArtifacts] = useState(false);
  const [visibleCount, setVisibleCount] = useState(ARTIFACT_PAGE_SIZE);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const { ref: containerRef, size: viewSize, isSmall } = useArtifactsViewSize();

  const managerSession = appController.managerSession;
  const session = managerSession.session;
  const project = managerSession.project;
  const workspace = managerSession.workspace;
  const sessionId = session?.id;

  useEffect(() => {
    telemetryService.log(LogEntry.myCreationsPanel, {
      from: 'manager',
      page: 'my_creations',
      type: 'display',
    });
  }, []);

  // ── JSONL-backed historical artifacts ──
  // Keep JSONL + file-stat validation in one async pipeline so only final,
  // displayable artifacts enter render state.
  const userId = appController.user.userId;

  useEffect(() => {
    if (!userId) return;
    let stale = false;
    setIsLoadingJsonlArtifacts(true);
    setJsonlArtifacts([]);

    void (async () => {
      try {
        const records = await ipcService.artifacts.list(userId);
        if (stale) return;
        const items: ArtifactItem[] = Array.isArray(records)
          ? records
              .flatMap(r => {
                const recordProject =
                  (typeof r.projectId === 'number'
                    ? appController.getProject(r.projectId)
                    : undefined) ??
                  findArtifactProject(r.taskSessionId) ??
                  findProjectByFilePath(r.absolutePath);
                if (recordProject?.type === 'remote') return [];
                const managerSessionName =
                  recordProject && recordProject === appController.managerProject
                    ? resolveManagerSessionName(r.taskSessionId)
                    : undefined;
                return [
                  {
                    filePath: r.absolutePath ?? '',
                    projectName:
                      managerSessionName || r.projectName || recordProject?.name || '',
                    taskName: '',
                    taskSessionId: r.taskSessionId ?? '',
                    modifiedAt: r.updatedAt ?? r.createdAt ?? 0,
                    messageId: r.messageId ?? '',
                    isDirectory: r.meta?.isDirectory ?? false,
                  },
                ];
              })
              .filter(item => {
                const ext = getExt(item.filePath);
                return item.isDirectory || DISPLAYED_ARTIFACT_EXTS.has(ext);
              })
          : [];

        const pathMeta = new Map<string, { item: ArtifactItem; isDirectory?: boolean }>();
        const groups = new Map<number, string[]>();
        for (const item of items) {
          const fullPath = resolveArtifactFilePath(item);
          pathMeta.set(fullPath, { item, isDirectory: item.isDirectory });
          const taskProject =
            findArtifactProject(item.taskSessionId) ?? findProjectByFilePath(fullPath);
          if (!taskProject) continue;
          const arr = groups.get(taskProject.id);
          if (arr) arr.push(fullPath);
          else groups.set(taskProject.id, [fullPath]);
        }
        const groupResults = await Promise.all(
          [...groups.entries()].map(async ([projectId, paths]) => {
            try {
              const stats = await ipcService.file.getFileStatBatch(projectId, paths);
              return { paths, stats };
            } catch {
              return { paths, stats: paths.map(() => null) };
            }
          }),
        );
        if (stale) return;
        const valid = new Map<string, ArtifactItem>();
        for (const { paths, stats } of groupResults) {
          for (let i = 0; i < paths.length; i++) {
            const stat = stats[i];
            if (!stat) continue;
            const meta = pathMeta.get(paths[i]);
            if (!meta) continue;
            if (meta.isDirectory ? !stat.isDirectory : !stat.isFile) continue;
            const existing = valid.get(paths[i]);
            const next = { ...meta.item, modifiedAt: stat.mtime };
            if (!existing || next.modifiedAt > existing.modifiedAt) {
              valid.set(paths[i], next);
            }
          }
        }
        setJsonlArtifacts([...valid.values()].sort((a, b) => b.modifiedAt - a.modifiedAt));
      } catch {
        if (!stale) setJsonlArtifacts([]);
      } finally {
        if (!stale) setIsLoadingJsonlArtifacts(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [userId]);

  const allArtifacts = useMemo(() => {
    return jsonlArtifacts;
  }, [jsonlArtifacts]);

  const projectOptions = useMemo(() => {
    const names = new Set<string>();
    for (const a of allArtifacts) {
      if (a.projectName) names.add(a.projectName);
    }
    return [...names].sort();
  }, [allArtifacts]);

  const typeOptions = useMemo(() => {
    const present = new Set<string>();
    for (const a of allArtifacts) {
      if (a.isDirectory) {
        present.add('files');
        continue;
      }
      const ext = getExt(a.filePath);
      for (const category of TYPE_CATEGORIES) {
        if (category.exts.includes(ext)) present.add(category.value);
      }
    }
    return TYPE_CATEGORIES.filter(c => present.has(c.value));
  }, [allArtifacts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Dedupe by absolute `fullPath`. We use the on-disk mtime (when
    // available) instead of the user-message timestamp so the displayed time
    // reflects when the file was actually written, not when the task was
    // initiated. Items without an mtime (e.g. file missing on disk) fall back
    // to the task timestamp for sorting but will be filtered out below.
    //
    // When the same absolute file path appears under both the Manager session
    // and a real Project sub-task, prefer the Project-owned record so users
    // see the artifact attributed to its actual project rather than Manager.
    const managerSessionId = sessionId;
    const isManagerArtifact = (item: (typeof allArtifacts)[number]) =>
      !!managerSessionId && item.taskSessionId === managerSessionId;
    const dedupMap = new Map<string, { item: (typeof allArtifacts)[number]; ts: number }>();
    for (const a of allArtifacts) {
      const fullPath = resolveArtifactFilePath(a);
      const key = fullPath;
      const ts = a.modifiedAt;
      const prev = dedupMap.get(key);
      if (!prev) {
        dedupMap.set(key, { item: a, ts });
        continue;
      }
      const prevIsManager = isManagerArtifact(prev.item);
      const currIsManager = isManagerArtifact(a);
      // Project-owned record wins over Manager-owned record regardless of ts.
      if (prevIsManager && !currIsManager) {
        dedupMap.set(key, { item: a, ts });
        continue;
      }
      if (!prevIsManager && currIsManager) {
        continue;
      }
      // Same ownership tier: keep the newer one.
      if (ts > prev.ts) {
        dedupMap.set(key, { item: a, ts });
      }
    }
    return [...dedupMap.values()]
      .sort((x, y) => y.ts - x.ts)
      .map(({ item, ts }) => ({ ...item, modifiedAt: ts }))
      .filter(a => {
        if (projectFilter !== 'all' && a.projectName !== projectFilter) return false;
        if (typeFilter !== 'all') {
          if (a.isDirectory) {
            if (typeFilter !== 'files') return false;
          } else {
            const ext = getExt(a.filePath);
            const exts = TYPE_BY_VALUE.get(typeFilter)?.exts ?? [];
            if (!exts.includes(ext)) return false;
          }
        }
        if (!q) return true;
        return (
          a.filePath.toLowerCase().includes(q) ||
          a.projectName.toLowerCase().includes(q) ||
          a.taskName.toLowerCase().includes(q)
        );
      });
  }, [allArtifacts, query, projectFilter, typeFilter, sessionId]);

  // Reset pagination whenever the result set effectively changes.
  useEffect(() => {
    setVisibleCount(ARTIFACT_PAGE_SIZE);
  }, [query, projectFilter, typeFilter, filtered.length]);

  const displayRows = useMemo<DisplayRow[]>(() => {
    const rows: DisplayRow[] = filtered.map(item => ({
      kind: 'artifact',
      ts: item.modifiedAt,
      item,
    }));

    return rows.sort((a, b) => b.ts - a.ts);
  }, [filtered]);

  const isArtifactsLoading = isLoadingJsonlArtifacts;
  const visibleRows = useMemo(
    () => (isArtifactsLoading ? [] : displayRows.slice(0, visibleCount)),
    [displayRows, isArtifactsLoading, visibleCount],
  );
  const hasMore = !isArtifactsLoading && visibleCount < displayRows.length;

  useEffect(() => {
    if (!hasMore) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisibleCount(prev => Math.min(prev + ARTIFACT_PAGE_SIZE, displayRows.length));
            break;
          }
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, displayRows.length]);

  const handleTaskClick = (taskSessionId: string) => {
    const task = resolveManagerTaskSnapshot(taskSessionId);
    if (!task) return;
    appController.managerSession.embeddedSessionPane.openTask(task);
    appViewModel.setActiveRightPanel('embedded', { persist: false });
  };

  const handleFileClick = (item: ArtifactItem) => {
    openArtifact({ item, fallbackWorkspace: workspace, openDetail: model.openDetail.bind(model) });
    telemetryService.log(LogEntry.myCreationsPanel, {
      from: 'manager',
      page: 'my_creations',
      type: 'click',
      target: 'file_link',
    });
  };

  const handleDownloadClick = async (item: ArtifactItem) => {
    const downloaded = await downloadArtifactToLocal(item);
    if (!downloaded) return;
    telemetryService.log(LogEntry.myCreationsPanel, {
      from: 'manager',
      page: 'my_creations',
      type: 'click',
      target: 'download',
    });
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  return (
    <>
      <MainTitleBar model={model} />
      <div
        ref={containerRef}
        data-size={viewSize}
        className='mx-auto flex w-full max-w-[752px] flex-1 flex-col gap-3 overflow-hidden px-3 pt-2'
      >
        <div className='flex shrink-0 flex-col gap-1 border-b border-black-clear-4-v2 pb-[14px]'>
          <h1 className='text-lg font-semibold text-black-clear-85-v2'>
            <Trans>My Creations</Trans>
          </h1>
          <p className='text-[12px] leading-4 text-black-clear-85-v2'>
            <Trans>See the key things you've created across all projects</Trans>
          </p>
        </div>

        <div className={cn('flex shrink-0 items-center gap-2', isSmall && 'flex-wrap')}>
          <div
            className={cn(
              'flex h-[32px] min-w-0 flex-1 items-center gap-1 rounded-[4px] border border-border-clear-6-4-v2 bg-background-feed-AI-background-v2 px-2',
              isSmall && 'basis-full',
            )}
          >
            <div className='flex shrink-0 items-center justify-center text-black-clear-35-v2'>
              <SearchIcon size={12} />
            </div>
            <input
              type='text'
              placeholder={t`Search`}
              value={query}
              onChange={e => setQuery(e.target.value)}
              onFocus={() => {
                telemetryService.log(LogEntry.myCreationsPanel, {
                  from: 'manager',
                  page: 'my_creations',
                  type: 'click',
                  target: 'search',
                });
              }}
              className='min-w-0 flex-1 bg-transparent text-[12px] leading-[18px] text-black-clear-85-v2 placeholder:text-black-clear-25-v2 outline-none'
            />
          </div>

          <FilterDropdown
            isOpen={projectMenuOpen}
            onOpenChange={setProjectMenuOpen}
            label={projectFilter === 'all' ? t`All projects` : projectFilter}
            options={[
              { value: 'all', label: t`All projects` },
              ...projectOptions.map(name => ({ value: name, label: name })),
            ]}
            selected={projectFilter}
            className={isSmall ? 'min-w-0 flex-1 justify-between' : undefined}
            onSelect={value => {
              telemetryService.log(LogEntry.myCreationsPanel, {
                from: 'manager',
                page: 'my_creations',
                type: 'click',
                target: 'project_filter',
              });
              setProjectFilter(value);
              setProjectMenuOpen(false);
            }}
          />

          <FilterDropdown
            isOpen={typeMenuOpen}
            onOpenChange={setTypeMenuOpen}
            label={
              typeFilter === 'all'
                ? t`All Types`
                : (TYPE_BY_VALUE.get(typeFilter)?.label() ?? t`All Types`)
            }
            options={[
              { value: 'all', label: t`All` },
              ...typeOptions.map(category => ({
                value: category.value,
                label: category.label(),
              })),
            ]}
            selected={typeFilter}
            className={isSmall ? 'min-w-0 flex-1 justify-between' : undefined}
            onSelect={value => {
              telemetryService.log(LogEntry.myCreationsPanel, {
                from: 'manager',
                page: 'my_creations',
                type: 'click',
                target: 'project_type',
              });
              setTypeFilter(value);
              setTypeMenuOpen(false);
            }}
          />
        </div>

        <div className='flex-1 overflow-y-auto'>
          {isArtifactsLoading ? (
            <div className='flex flex-col items-center justify-center gap-2 py-12 text-black-clear-35-v2'>
              <div className='size-6 rounded-full border-2 border-black-clear-15-v2 border-t-transparent animate-spin' />
              <p className='text-[12px] leading-[18px]'>
                <Trans>Loading creations…</Trans>
              </p>
            </div>
          ) : displayRows.length === 0 && !isArtifactsLoading ? (
            <div className='flex flex-col items-center justify-center gap-2 py-12 text-black-clear-35-v2'>
              {query ? <Folder2Icon size={24} /> : <ArtifactsIcon size={24} />}
              <p className='text-[12px] leading-[18px]'>
                {query ? t`No matching files` : t`No creations yet`}
              </p>
            </div>
          ) : (
            <table className='w-full table-fixed border-separate border-spacing-0 text-[12px] leading-[18px]'>
              <colgroup>
                <col />
                {!isSmall && <col className='w-[120px]' />}
                {!isSmall && <col className='w-[160px]' />}
                <col className='w-[40px]' />
              </colgroup>
              <thead>
                <tr className='text-[11px] leading-[16px] text-black-clear-55-v2 [&>th]:border-b [&>th]:border-black-clear-4-v2'>
                  <th className='pl-3 pr-2 pb-[14px] text-left font-normal'>
                    <Trans>Name</Trans>
                  </th>
                  {!isSmall && (
                    <th className='px-2 pb-[14px] text-left font-normal'>
                      <Trans>Project</Trans>
                    </th>
                  )}
                  {!isSmall && (
                    <th className='px-2 pb-[14px] text-left font-normal'>
                      <Trans>Time</Trans>
                    </th>
                  )}
                  <th className='pl-2 pr-5 pb-[14px]' />
                </tr>
              </thead>
              <tbody className='[&>tr:first-child>td]:pt-[8px]'>
                {visibleRows.map(row => {
                  const item = row.item;
                  const projectLabel = item.projectName || '—';
                  const timeLabel = formatTime(item.modifiedAt);
                  return (
                    <tr
                      key={`${item.taskSessionId}::${item.filePath}`}
                      className='group cursor-pointer transition-colors [&>td]:hover:bg-black-clear-4-v2 [&>td:first-child]:rounded-l-[8px] [&>td:last-child]:rounded-r-[8px]'
                      onClick={() => handleFileClick(item)}
                    >
                      <td className='max-w-0 overflow-hidden pl-3 pr-2 py-[6px]'>
                        <Tooltip
                          content={resolveArtifactFilePath(item)}
                          placement='top'
                          closeDelay={0}
                          classNames={{
                            content: 'max-w-[288px] whitespace-normal break-all text-left',
                          }}
                          triggerClassName='flex min-w-0 max-w-full'
                        >
                          <div className='flex min-w-0 max-w-full items-center gap-2 overflow-hidden'>
                            <div className='flex size-7 shrink-0 items-center justify-center rounded-[4px]'>
                              <ArtifactThumb item={item} />
                            </div>
                            <div className='[direction:rtl] min-w-0 max-w-full flex-1'>
                              <div className='[direction:ltr] truncate text-black-clear-85-v2'>
                                {getFileName(item.filePath)}
                              </div>
                              {isSmall && (
                                <div className='[direction:ltr] truncate text-[11px] leading-4 text-black-clear-45-v2'>
                                  {projectLabel} · {timeLabel}
                                </div>
                              )}
                            </div>
                          </div>
                        </Tooltip>
                      </td>
                      {!isSmall && (
                        <td className='px-2 py-[6px] truncate text-black-clear-55-v2'>
                          {projectLabel}
                        </td>
                      )}
                      {!isSmall && (
                        <td className='px-2 py-[6px] truncate text-black-clear-55-v2'>
                          {timeLabel}
                        </td>
                      )}
                      <td className='pl-2 pr-5 py-[6px] text-right'>
                        <div className='inline-flex items-center justify-end gap-2'>
                          <button
                            type='button'
                            className='inline-flex size-3 cursor-pointer items-center justify-center text-black-clear-55-v2 transition-colors hover:text-black-clear-85-v2'
                            title={t`Open in editor`}
                            onClick={e => {
                              e.stopPropagation();
                              telemetryService.log(LogEntry.myCreationsPanel, {
                                from: 'manager',
                                page: 'my_creations',
                                type: 'click',
                                target: 'open_in_editor',
                              });
                              handleFileClick(item);
                            }}
                          >
                            <ExpandLargeWindowIcon size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {displayRows.length > 0 && hasMore && (
            <div
              ref={loadMoreSentinelRef}
              className='flex items-center justify-center py-3 text-[11px] leading-4 text-black-clear-35-v2'
            >
              <Trans>Loading more…</Trans>
            </div>
          )}
        </div>
      </div>
    </>
  );
});

interface FilterDropdownProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  options: { value: string; label: string }[];
  selected: string;
  onSelect: (value: string) => void;
  className?: string;
}

function FilterDropdown({
  isOpen,
  onOpenChange,
  label,
  options,
  selected,
  onSelect,
  className,
}: FilterDropdownProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const frame = requestAnimationFrame(() => {
      const popover = listRef.current?.closest<HTMLElement>('.popover-dropdown');
      if (popover) popover.scrollTop = 0;
    });

    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  return (
    <Popover
      triggerScaleOnOpen={false}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      placement='bottom-end'
    >
      <PopoverTrigger>
        <button
          type='button'
          className={cn(
            'flex h-[32px] w-[120px] shrink-0 items-center gap-2 rounded-[4px] border border-border-clear-6-4-v2 bg-background-feed-AI-background-v2 px-2 text-[12px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2 transition-colors',
            className,
          )}
        >
          <span className='flex-1 truncate text-left'>{label}</span>
          <ArrowDownAIcon
            className={cn(
              'size-3 shrink-0 text-black-clear-45-v2 transition-transform',
              isOpen && 'rotate-180',
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className='popover-dropdown min-w-[160px] p-[6px]'>
        <div ref={listRef} className='flex w-full flex-col gap-[2px]'>
          {options.map((option, index) => {
            const isSelected = selected === option.value;
            return (
              <button
                key={option.value}
                type='button'
                autoFocus={index === 0}
                className={cn(
                  'flex h-[30px] w-full items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-left transition-colors hover:bg-black-clear-4-v2',
                  isSelected && 'bg-black-clear-4-v2',
                )}
                onClick={() => onSelect(option.value)}
              >
                <span className='flex-1 truncate text-[12px] leading-[18px] text-black-clear-85-v2'>
                  {option.label}
                </span>
                {isSelected && <CheckIcon className='size-[14px] text-black-clear-100-v2' />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
