import { type RefObject, useEffect, useState } from 'react';
import type { ProjectsSectionModel, WorkspaceGroup } from './ProjectsSectionModel';
import { type SidebarProjectRevealRequest, subscribeToSidebarProjectReveal } from './sidebarProjectReveal';

function revealHeader(header: HTMLDivElement) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      header?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center',
      });
      if (header && !reduceMotion) {
        const surface = header.firstElementChild;
        if (surface instanceof HTMLElement) {
          surface.animate(
            [
              { backgroundColor: 'rgba(127, 127, 127, 0.12)' },
              { backgroundColor: 'rgba(127, 127, 127, 0)' },
            ],
            {
              duration: 1400,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            },
          );
        }
      }
}

export function useSidebarProjectReveal(
  vm: ProjectsSectionModel,
  workspaceGroups: readonly WorkspaceGroup[],
  showAllProjects: boolean,
  headerRefsMap: RefObject<Map<string, HTMLDivElement>>,
  setCollapseMap: RefObject<Map<string, (value: boolean) => void>>,
) {
  const [projectRevealRequest, setProjectRevealRequest] =
    useState<SidebarProjectRevealRequest | null>(null);
  useEffect(
    () => subscribeToSidebarProjectReveal(setProjectRevealRequest),
    [],
  );

  useEffect(() => {
    if (!projectRevealRequest) return;
    const group = workspaceGroups.find(candidate =>
      candidate.project.id === projectRevealRequest.projectId &&
      candidate.project.sourceKind === projectRevealRequest.projectSource &&
      (!projectRevealRequest.workspaceId ||
        candidate.workspace.id === projectRevealRequest.workspaceId),
    );
    if (!group) return;

    vm.setWorkspaceCollapsed(group.key, false);
    if (!vm.isProjectPinned(group.project) && !showAllProjects) {
      vm.setShowAllProjects(true);
      return;
    }

    const frame = requestAnimationFrame(() => {
      setCollapseMap.current.get(group.key)?.(false);
      const header = headerRefsMap.current.get(group.key);
      if (header) revealHeader(header);
      if (header) {
        setProjectRevealRequest(current =>
          current === projectRevealRequest ? null : current,
        );
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [projectRevealRequest, showAllProjects, workspaceGroups, vm, headerRefsMap, setCollapseMap]);

}
