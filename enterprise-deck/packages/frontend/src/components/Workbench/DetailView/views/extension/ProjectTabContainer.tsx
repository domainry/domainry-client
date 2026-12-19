import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ClosureIcon, IncreaseIcon } from '@verdent/design/icons';
import { cn, Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ScrollableTabStrip } from './ScrollableTabStrip';

export const PROJECT_SELECTION_POPOVER_CLASS_NAME =
  'popover-dropdown !w-[200px] !min-w-[200px] !max-w-[200px] !overflow-hidden';
export const PROJECT_SELECTION_LIST_CLASS_NAME =
  'flex max-h-[368px] w-full flex-col gap-[2px] overflow-y-auto overscroll-contain';

interface ProjectTabContainerProps<TProject> {
  projects: readonly TProject[];
  getProjectId: (project: TProject) => string;
  getProjectName: (project: TProject) => string;
  renderProjectIcon: (project: TProject, size: 'tab' | 'menu') => ReactNode;
  renderContent: (project: TProject) => ReactNode;
  activeProjectId?: string | null;
  openProjectIds?: readonly string[];
  onActiveProjectChange?: (project: TProject | null) => void;
  onOpenProjectIdsChange?: (projectIds: readonly string[]) => void;
  initialOpenCount?: number;
  emptyContent?: ReactNode;
  onProjectMenuOpen?: () => void;
  onAllProjectsClosed?: () => void;
}

function reconcileOpenProjectIds(
  openProjectIds: string[],
  availableProjectIds: readonly string[],
  initialOpenCount: number,
): string[] {
  const available = new Set(availableProjectIds);
  const stillAvailable = openProjectIds.filter(id => available.has(id));
  const fillIds = availableProjectIds
    .filter(id => !stillAvailable.includes(id))
    .slice(0, Math.max(0, initialOpenCount - stillAvailable.length));
  const next = [...stillAvailable, ...fillIds];
  if (
    next.length === openProjectIds.length &&
    next.every((id, index) => id === openProjectIds[index])
  ) {
    return openProjectIds;
  }
  return next;
}

function ProjectTabContainerView<TProject>({
  projects,
  getProjectId,
  getProjectName,
  renderProjectIcon,
  renderContent,
  activeProjectId: controlledActiveProjectId,
  openProjectIds: controlledOpenProjectIds,
  onActiveProjectChange,
  onOpenProjectIdsChange,
  initialOpenCount = 2,
  emptyContent = null,
  onProjectMenuOpen,
  onAllProjectsClosed,
}: ProjectTabContainerProps<TProject>) {
  useLingui();
  const [tabState, setTabState] = useState(() => {
    const openProjectIds = projects.slice(0, initialOpenCount).map(getProjectId);
    return {
      openProjectIds,
      activeProjectId: openProjectIds[0] ?? null,
      desiredOpenCount: initialOpenCount,
    };
  });
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);

  const projectById = useMemo(
    () => new Map(projects.map(project => [getProjectId(project), project])),
    [getProjectId, projects],
  );
  const availableProjectIds = useMemo(() => [...projectById.keys()], [projectById]);
  const showProjectMenu = availableProjectIds.length > initialOpenCount;
  const reconciledOpenProjectIds =
    controlledOpenProjectIds === undefined
      ? reconcileOpenProjectIds(
          tabState.openProjectIds,
          availableProjectIds,
          showProjectMenu ? tabState.desiredOpenCount : availableProjectIds.length,
        )
      : (() => {
          const available = new Set(availableProjectIds);
          const restored = [...new Set(controlledOpenProjectIds)].filter(id => available.has(id));
          if (!showProjectMenu) {
            return reconcileOpenProjectIds(restored, availableProjectIds, availableProjectIds.length);
          }
          return restored.length > 0 ? restored : availableProjectIds.slice(0, 1);
        })();
  const requestedActiveProjectId =
    controlledActiveProjectId !== undefined
      ? controlledActiveProjectId
      : tabState.activeProjectId;
  const openProjectIds =
    requestedActiveProjectId &&
    projectById.has(requestedActiveProjectId) &&
    !reconciledOpenProjectIds.includes(requestedActiveProjectId)
      ? [...reconciledOpenProjectIds, requestedActiveProjectId]
      : reconciledOpenProjectIds;
  const activeProjectId =
    requestedActiveProjectId &&
    projectById.has(requestedActiveProjectId) &&
    openProjectIds.includes(requestedActiveProjectId)
      ? requestedActiveProjectId
      : (openProjectIds[0] ?? null);

  useEffect(() => {
    if (controlledOpenProjectIds !== undefined) return;
    setTabState(current => {
      const nextOpenProjectIds = reconcileOpenProjectIds(
        current.openProjectIds,
        availableProjectIds,
        showProjectMenu ? current.desiredOpenCount : availableProjectIds.length,
      );
      const requestedProjectId =
        controlledActiveProjectId !== undefined
          ? controlledActiveProjectId
          : current.activeProjectId;
      const nextOpenProjectIdsWithActive =
        requestedProjectId &&
        projectById.has(requestedProjectId) &&
        !nextOpenProjectIds.includes(requestedProjectId)
          ? [...nextOpenProjectIds, requestedProjectId]
          : nextOpenProjectIds;
      const nextActiveProjectId =
        requestedProjectId &&
        projectById.has(requestedProjectId) &&
        nextOpenProjectIdsWithActive.includes(requestedProjectId)
          ? requestedProjectId
          : (nextOpenProjectIdsWithActive[0] ?? null);
      if (
        nextOpenProjectIdsWithActive === current.openProjectIds &&
        nextActiveProjectId === current.activeProjectId
      ) {
        return current;
      }
      return {
        openProjectIds: nextOpenProjectIdsWithActive,
        activeProjectId: nextActiveProjectId,
        desiredOpenCount: current.desiredOpenCount,
      };
    });
  }, [
    availableProjectIds,
    controlledActiveProjectId,
    controlledOpenProjectIds,
    projectById,
    showProjectMenu,
  ]);

  const openProjects = openProjectIds.flatMap(id => {
    const project = projectById.get(id);
    return project ? [project] : [];
  });
  const remainingProjects = projects.filter(project => !openProjectIds.includes(getProjectId(project)));
  const activeProject = activeProjectId ? projectById.get(activeProjectId) : undefined;

  useEffect(() => {
    if (availableProjectIds.length === 0 && controlledActiveProjectId !== null) return;
    if (controlledActiveProjectId === undefined || controlledActiveProjectId !== activeProjectId) {
      onActiveProjectChange?.(activeProject ?? null);
    }
  }, [
    activeProject,
    activeProjectId,
    availableProjectIds.length,
    controlledActiveProjectId,
    onActiveProjectChange,
  ]);

  const openProjectIdsKey = openProjectIds.join('\u0000');
  const openProjectIdsRef = useRef(openProjectIds);
  const onOpenProjectIdsChangeRef = useRef(onOpenProjectIdsChange);
  openProjectIdsRef.current = openProjectIds;
  onOpenProjectIdsChangeRef.current = onOpenProjectIdsChange;
  useEffect(() => {
    onOpenProjectIdsChangeRef.current?.(openProjectIdsRef.current);
  }, [openProjectIdsKey]);

  useEffect(() => {
    if (!showProjectMenu || remainingProjects.length === 0) setProjectMenuOpen(false);
  }, [remainingProjects.length, showProjectMenu]);

  const openProject = (project: TProject) => {
    const projectId = getProjectId(project);
    const nextOpenProjectIds = openProjectIds.includes(projectId)
      ? openProjectIds
      : [...openProjectIds, projectId];
    setTabState(current => {
      return {
        openProjectIds: nextOpenProjectIds,
        activeProjectId: projectId,
        desiredOpenCount: nextOpenProjectIds.length,
      };
    });
    onOpenProjectIdsChange?.(nextOpenProjectIds);
    if (controlledActiveProjectId !== undefined) onActiveProjectChange?.(project);
    setProjectMenuOpen(false);
  };

  const selectProject = (project: TProject) => {
    const projectId = getProjectId(project);
    setTabState(current => ({ ...current, activeProjectId: projectId }));
    if (controlledActiveProjectId !== undefined) onActiveProjectChange?.(project);
  };

  const closeProject = (projectId: string) => {
    const closingIndex = openProjectIds.indexOf(projectId);
    if (closingIndex < 0) return;

    const nextOpenProjectIds = openProjectIds.filter(id => id !== projectId);
    if (nextOpenProjectIds.length === 0 && !onAllProjectsClosed) return;
    const nextActiveProjectId =
      projectId === activeProjectId
        ? nextOpenProjectIds[Math.min(closingIndex, nextOpenProjectIds.length - 1)]
        : activeProjectId;
    setTabState({
      openProjectIds: nextOpenProjectIds,
      activeProjectId: nextActiveProjectId ?? null,
      desiredOpenCount: nextOpenProjectIds.length,
    });
    onOpenProjectIdsChange?.(nextOpenProjectIds);
    if (controlledActiveProjectId !== undefined && projectId === activeProjectId) {
      onActiveProjectChange?.(
        nextActiveProjectId ? (projectById.get(nextActiveProjectId) ?? null) : null,
      );
    }
    if (nextOpenProjectIds.length === 0) onAllProjectsClosed?.();
  };

  return (
    <div className='flex min-h-0 flex-1 flex-col overflow-hidden'>
      <ScrollableTabStrip
        className='h-12 shrink-0 border-b-[0.5px] border-black-clear-10-v2'
        contentClassName='h-12 gap-[6px] px-2 py-2'
        activeItemId={activeProjectId}
      >
        {openProjects.map(project => {
          const projectId = getProjectId(project);
          const active = projectId === activeProjectId;
          const canClose =
            (showProjectMenu && openProjects.length > 1) ||
            (openProjects.length === 1 && onAllProjectsClosed !== undefined);
          return (
            <div
              key={projectId}
              className={cn(
                'group relative flex h-8 max-w-[220px] shrink-0 items-center rounded-[8px] text-[14px] font-normal leading-[22px] transition-colors',
                active
                  ? 'bg-background-deck-leftbutton-v2'
                  : 'hover:bg-background-deck-leftbutton-v2',
                active ? 'text-black-clear-85-v2' : 'text-black-clear-65-v2',
              )}
              data-tab-scroll-item-id={projectId}
            >
              <button
                type='button'
                role='tab'
                aria-selected={active}
                onClick={() => selectProject(project)}
                className='flex h-full min-w-0 items-center gap-1 rounded-[8px] px-2 py-[5px]'
              >
                <span
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center transition-opacity',
                    canClose && 'group-hover:opacity-0',
                  )}
                >
                  {renderProjectIcon(project, 'tab')}
                </span>
                <span className='truncate'>{getProjectName(project)}</span>
              </button>
              {canClose && (
                <button
                  type='button'
                  aria-label={t`Close tab`}
                  data-project-tab-close={projectId}
                  className='pointer-events-none absolute left-2 flex size-3.5 items-center justify-center rounded text-black-clear-45-v2 opacity-0 transition-opacity hover:bg-black-clear-6-v2 hover:text-black-clear-65-v2 group-hover:pointer-events-auto group-hover:opacity-100'
                  onClick={() => closeProject(projectId)}
                >
                  <ClosureIcon size={12} />
                </button>
              )}
            </div>
          );
        })}

        {showProjectMenu && (
          <Popover
            isOpen={remainingProjects.length > 0 && projectMenuOpen}
            onOpenChange={open => {
              const nextOpen = remainingProjects.length > 0 && open;
              setProjectMenuOpen(nextOpen);
              if (nextOpen) onProjectMenuOpen?.();
            }}
            placement='bottom-start'
            offset={4}
            triggerScaleOnOpen={false}
          >
            <PopoverTrigger>
              <button
                type='button'
                disabled={remainingProjects.length === 0}
                aria-label={t`Add project`}
                title={t`Add project`}
                className='flex size-8 shrink-0 items-center justify-center rounded-[8px] text-black-clear-85-v2 transition-colors enabled:hover:bg-background-deck-leftbutton-v2 disabled:opacity-35'
              >
                <IncreaseIcon size={16} />
              </button>
            </PopoverTrigger>
            <PopoverContent className={PROJECT_SELECTION_POPOVER_CLASS_NAME}>
              <div className={PROJECT_SELECTION_LIST_CLASS_NAME}>
                {remainingProjects.map(project => {
                  const projectId = getProjectId(project);
                  return (
                    <button
                      key={projectId}
                      type='button'
                      onClick={() => openProject(project)}
                      className='flex h-[30px] w-full min-w-0 items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-left text-[12px] font-normal leading-[18px] text-black-clear-85-v2 outline-none transition-colors hover:bg-black-clear-4-v2 focus-visible:bg-black-clear-4-v2'
                    >
                      <span className='flex size-4 shrink-0 items-center justify-center'>
                        {renderProjectIcon(project, 'menu')}
                      </span>
                      <span className='min-w-0 flex-1 truncate'>{getProjectName(project)}</span>
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </ScrollableTabStrip>

      <div className='flex min-h-0 flex-1 overflow-hidden'>
        {activeProject ? renderContent(activeProject) : emptyContent}
      </div>
    </div>
  );
}

export const ProjectTabContainer = observer(ProjectTabContainerView) as typeof ProjectTabContainerView;
