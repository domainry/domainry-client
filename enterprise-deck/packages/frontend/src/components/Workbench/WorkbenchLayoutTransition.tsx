import {
  createContext,
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { flushSync } from 'react-dom';

import './WorkbenchLayoutTransition.css';

type ScopedViewTransitionElement = HTMLDivElement & {
  startViewTransition?: (update: ViewTransitionUpdateCallback) => ViewTransition;
};

type RunLayoutTransition = (update: () => void) => void;

interface ActiveLayoutTransition {
  transition: ViewTransition;
  scope: ScopedViewTransitionElement;
  activeAttribute: string;
  preparedLayout: PreparedMainPaneLayout | null;
}

interface PreparedMainPaneLayout {
  start: () => void;
  release: () => void;
}

type PrepareLayout = (scope: ScopedViewTransitionElement) => PreparedMainPaneLayout | null;

interface ScopedTransitionOptions {
  scopeRef: RefObject<ScopedViewTransitionElement | null>;
  activeAttribute: string;
  prepareLayout?: PrepareLayout;
}

const LAYOUT_TRANSITION_READY_ATTRIBUTE = 'data-layout-transition-ready';
const MAIN_PANE_LEFT_PROPERTY = '--workbench-main-pane-left-before-transition';
const MAIN_PANE_WIDTH_PROPERTY = '--workbench-main-pane-width-before-transition';

function prepareMainPaneLayout(
  scope: ScopedViewTransitionElement,
): PreparedMainPaneLayout | null {
  const mainPane = scope.querySelector<HTMLElement>("[data-pane-key='main']");
  if (!mainPane) return null;

  scope.style.setProperty(MAIN_PANE_LEFT_PROPERTY, mainPane.style.left);
  scope.style.setProperty(MAIN_PANE_WIDTH_PROPERTY, mainPane.style.width);

  return {
    start: () => scope.setAttribute(LAYOUT_TRANSITION_READY_ATTRIBUTE, ''),
    release: () => {
      scope.removeAttribute(LAYOUT_TRANSITION_READY_ATTRIBUTE);
      scope.style.removeProperty(MAIN_PANE_LEFT_PROPERTY);
      scope.style.removeProperty(MAIN_PANE_WIDTH_PROPERTY);
    },
  };
}

function cancelActiveTransition(activeTransition: ActiveLayoutTransition): void {
  activeTransition.scope.removeAttribute(activeTransition.activeAttribute);
  activeTransition.preparedLayout?.release();
  activeTransition.transition.skipTransition();
}

interface WorkbenchLayoutTransitionContextValue {
  enabled: boolean;
  run: RunLayoutTransition;
  runSidebar: RunLayoutTransition;
  detailScopeRef: RefObject<ScopedViewTransitionElement | null>;
  sidebarScopeRef: RefObject<ScopedViewTransitionElement | null>;
}

const WorkbenchLayoutTransitionContext =
  createContext<WorkbenchLayoutTransitionContextValue | null>(null);

interface WorkbenchLayoutTransitionProps {
  children: ReactNode;
  controls: ReactNode;
  enabled: boolean;
  canTransition: boolean;
}

export function WorkbenchLayoutTransition({
  children,
  controls,
  enabled,
  canTransition,
}: WorkbenchLayoutTransitionProps) {
  const detailScopeRef = useRef<ScopedViewTransitionElement>(null);
  const sidebarScopeRef = useRef<ScopedViewTransitionElement>(null);
  const activeTransitionRef = useRef<ActiveLayoutTransition | null>(null);

  useEffect(() => {
    if (enabled && canTransition) return;

    const activeTransition = activeTransitionRef.current;
    if (!activeTransition) return;

    activeTransitionRef.current = null;
    cancelActiveTransition(activeTransition);
  }, [canTransition, enabled]);

  useEffect(
    () => () => {
      const activeTransition = activeTransitionRef.current;
      if (!activeTransition) return;

      activeTransitionRef.current = null;
      cancelActiveTransition(activeTransition);
    },
    [],
  );

  const runScopedTransition = useCallback(
    ({ scopeRef, activeAttribute, prepareLayout }: ScopedTransitionOptions, update: () => void) => {
      if (!enabled || !canTransition) {
        update();
        return;
      }

      const scope = scopeRef.current;
      if (!scope) {
        update();
        return;
      }
      const startViewTransition = scope.startViewTransition;
      if (!startViewTransition) {
        update();
        return;
      }

      const previousTransition = activeTransitionRef.current;
      if (previousTransition) {
        activeTransitionRef.current = null;
        cancelActiveTransition(previousTransition);
      }
      const preparedLayout = prepareLayout?.(scope) ?? null;
      scope.setAttribute(activeAttribute, '');

      let updateError: unknown;
      let updateFailed = false;
      let updateStarted = false;
      const commitUpdate = () => {
        updateStarted = true;
        try {
          flushSync(update);
        } catch (error) {
          updateFailed = true;
          updateError = error;
          throw error;
        }
      };

      let transition: ViewTransition;
      try {
        transition = startViewTransition.call(scope, commitUpdate);
      } catch (error) {
        scope.removeAttribute(activeAttribute);
        preparedLayout?.release();
        if (updateFailed) throw updateError;
        if (!updateStarted) update();
        return;
      }

      const activeTransition = { transition, scope, activeAttribute, preparedLayout };
      activeTransitionRef.current = activeTransition;
      void transition.ready.then(
        () => {
          if (activeTransitionRef.current !== activeTransition) return;
          preparedLayout?.start();
        },
        () => undefined,
      );
      const cleanup = () => {
        if (activeTransitionRef.current !== activeTransition) return;
        activeTransitionRef.current = null;
        scope.removeAttribute(activeAttribute);
        preparedLayout?.release();
      };
      void transition.finished.then(cleanup, cleanup);
    },
    [canTransition, enabled],
  );
  const runLayoutTransition = useCallback<RunLayoutTransition>(
    update =>
      runScopedTransition(
        {
          scopeRef: detailScopeRef,
          activeAttribute: 'data-layout-transition-active',
          prepareLayout: prepareMainPaneLayout,
        },
        update,
      ),
    [runScopedTransition],
  );
  const runSidebarTransition = useCallback<RunLayoutTransition>(
    update =>
      runScopedTransition(
        {
          scopeRef: sidebarScopeRef,
          activeAttribute: 'data-sidebar-layout-transition-active',
        },
        update,
      ),
    [runScopedTransition],
  );
  const contextValue = useMemo(
    () => ({
      enabled,
      run: runLayoutTransition,
      runSidebar: runSidebarTransition,
      detailScopeRef,
      sidebarScopeRef,
    }),
    [enabled, runLayoutTransition, runSidebarTransition],
  );

  return (
    <WorkbenchLayoutTransitionContext.Provider value={contextValue}>
      <div className={enabled ? 'relative h-full w-full overflow-hidden' : 'contents'}>
        {children}
        {controls}
      </div>
    </WorkbenchLayoutTransitionContext.Provider>
  );
}

interface WorkbenchLayoutTransitionScopeProps {
  children: ReactNode;
}

export function WorkbenchLayoutTransitionScope({
  children,
}: WorkbenchLayoutTransitionScopeProps) {
  const context = useContext(WorkbenchLayoutTransitionContext);
  if (!context) {
    throw new Error('WorkbenchLayoutTransitionScope must be rendered inside its provider');
  }

  return (
    <div
      ref={context.detailScopeRef}
      className={
        context.enabled
          ? 'workbench-layout-transition absolute top-0 right-0 bottom-0 overflow-hidden'
          : 'contents'
      }
      style={context.enabled ? { left: 'var(--sidebar-width)' } : undefined}
    >
      <div
        className={context.enabled ? 'absolute top-0 bottom-0' : 'contents'}
        style={
          context.enabled
            ? {
                left: 'calc(-1 * var(--sidebar-width))',
                width: 'calc(100% + var(--sidebar-width))',
              }
            : undefined
        }
      >
        {children}
      </div>
    </div>
  );
}

interface WorkbenchSidebarTransitionScopeProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function WorkbenchSidebarTransitionScope({
  children,
  className,
  style,
}: WorkbenchSidebarTransitionScopeProps) {
  const context = useContext(WorkbenchLayoutTransitionContext);
  if (!context) {
    throw new Error('WorkbenchSidebarTransitionScope must be rendered inside its provider');
  }

  return (
    <div
      ref={context.sidebarScopeRef}
      className={`${context.enabled ? 'workbench-sidebar-transition ' : ''}${className ?? ''}`}
      style={style}
    >
      {children}
    </div>
  );
}

export function useWorkbenchLayoutTransition(): RunLayoutTransition {
  const context = useContext(WorkbenchLayoutTransitionContext);
  if (!context) {
    throw new Error(
      'useWorkbenchLayoutTransition must be rendered inside WorkbenchLayoutTransition',
    );
  }
  return context.run;
}

export function useWorkbenchSidebarTransition(): RunLayoutTransition {
  const context = useContext(WorkbenchLayoutTransitionContext);
  if (!context) {
    throw new Error(
      'useWorkbenchSidebarTransition must be rendered inside WorkbenchLayoutTransition',
    );
  }
  return context.runSidebar;
}
