export interface SidebarProjectRevealRequest {
  projectId: string | number;
  projectSource: 'local' | 'cloud';
  workspaceId?: string;
}

const SIDEBAR_PROJECT_REVEAL_EVENT = 'verdent:sidebar-project-reveal';

export function requestSidebarProjectReveal(request: SidebarProjectRevealRequest) {
  window.dispatchEvent(
    new CustomEvent<SidebarProjectRevealRequest>(SIDEBAR_PROJECT_REVEAL_EVENT, {
      detail: request,
    }),
  );
}

export function subscribeToSidebarProjectReveal(
  listener: (request: SidebarProjectRevealRequest) => void,
) {
  const handleReveal = (event: Event) => {
    listener((event as CustomEvent<SidebarProjectRevealRequest>).detail);
  };
  window.addEventListener(SIDEBAR_PROJECT_REVEAL_EVENT, handleReveal);
  return () => window.removeEventListener(SIDEBAR_PROJECT_REVEAL_EVENT, handleReveal);
}
