'use client';

import React, {
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import type { UIElement, Spec, StateStore, ComputedFunction } from '../core';
import {
  resolveElementProps,
  resolveBindings,
  resolveActionParam,
  evaluateVisibility,
  getByPath,
  type PropResolutionContext,
} from '../core';
import type { EventHandle } from './catalog-types';
import { useVisibility } from './contexts/visibility';
import { useActions } from './contexts/actions';
import { useStateStore } from './contexts/state';
import { StateProvider } from './contexts/state';
import { VisibilityProvider } from './contexts/visibility';
import { ActionProvider } from './contexts/actions';
import { ValidationProvider } from './contexts/validation';
import { ConfirmDialog } from './contexts/actions';
import { RepeatScopeProvider, useRepeatScope } from './contexts/repeat-scope';

/**
 * Props passed to component renderers
 */
export interface ComponentRenderProps<P = Record<string, unknown>> {
  /** The element being rendered */
  element: UIElement<string, P>;
  /**
   * The key under which this element is registered in `spec.elements`.
   * Stable identifier for state paths, persistence, or cross-referencing.
   * Optional only to preserve backwards compatibility with callers that
   * construct `ComponentRenderProps` manually; the renderer always populates
   * it.
   */
  elementKey?: string;
  /** Full spec so advanced layout components can inspect sibling metadata */
  spec: Spec;
  /** Rendered children */
  children?: ReactNode;
  /** Emit a named event. The renderer resolves the event to action binding(s) from the element's `on` field. Always provided by the renderer. */
  emit: (event: string) => void;
  /** Get an event handle with metadata (shouldPreventDefault, bound). Use when you need to inspect event bindings. */
  on: (event: string) => EventHandle;
  /**
   * Two-way binding paths resolved from `$bindState` / `$bindItem` expressions.
   * Maps prop name → absolute state path for write-back.
   * Only present when at least one prop uses `{ $bindState: "..." }` or `{ $bindItem: "..." }`.
   */
  bindings?: Record<string, string>;
  /** Whether the parent is loading */
  loading?: boolean;
}

/**
 * Component renderer type
 */
export type ComponentRenderer<P = Record<string, unknown>> = ComponentType<ComponentRenderProps<P>>;

/**
 * Registry of component renderers
 */
// React component prop variance requires a wide registry type here so that
// concrete renderers with narrower props remain assignable.
export type ComponentRegistry = Record<string, ComponentRenderer<any>>;

/**
 * Props for the Renderer component
 */
export interface RendererProps {
  /** The UI spec to render */
  spec: Spec | null;
  /** Component registry */
  registry: ComponentRegistry;
  /** Whether the spec is currently loading/streaming */
  loading?: boolean;
  /** Fallback component for unknown types */
  fallback?: ComponentRenderer;
}

// ---------------------------------------------------------------------------
// ElementErrorBoundary – catches rendering errors in individual elements so
// a single bad component never crashes the whole page.
// ---------------------------------------------------------------------------

interface ElementErrorBoundaryProps {
  elementType: string;
  children: ReactNode;
}

interface ElementErrorBoundaryState {
  hasError: boolean;
}

class ElementErrorBoundary extends React.Component<
  ElementErrorBoundaryProps,
  ElementErrorBoundaryState
> {
  constructor(props: ElementErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ElementErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      `[json-render] Rendering error in <${this.props.elementType}>:`,
      error,
      info.componentStack,
    );
  }

  render() {
    if (this.state.hasError) {
      // Render nothing – the element silently disappears rather than
      // crashing the entire application.
      return null;
    }
    return this.props.children;
  }
}

// ---------------------------------------------------------------------------
// FunctionsContext – provides $computed functions to the element tree
// ---------------------------------------------------------------------------

const EMPTY_FUNCTIONS: Record<string, ComputedFunction> = {};

const FunctionsContext = React.createContext<Record<string, ComputedFunction>>(EMPTY_FUNCTIONS);

function useFunctions(): Record<string, ComputedFunction> {
  const functions = React.useContext(FunctionsContext);
  return functions;
}

/**
 * Carries the renderer's registry/loading/fallback down to descendants so
 * a component can resolve a slot prop (array of element keys used as
 * `headerExtra`/`footer`/similar) into rendered React children — mirroring
 * the standard `element.children` contract.
 */
interface RendererOptions {
  registry: ComponentRegistry;
  loading?: boolean;
  fallback?: ComponentRenderer;
}

const RendererOptionsContext = React.createContext<RendererOptions | null>(null);

/**
 * Resolve a slot prop value into rendered React children.
 *
 * Accepts `string[]` (array of element keys, as declared by `children[]`
 * props in the component catalog). Returns `null` for non-array values
 * (callers handle the string-caption branch separately).
 */
export function useSlotChildren(slot: unknown, spec: Spec): React.ReactNode {
  const options = React.useContext(RendererOptionsContext);

  const rendered = React.useMemo(() => {
    if (!Array.isArray(slot) || !options) return null;
    const nodes: React.ReactNode[] = [];
    for (const key of slot) {
      if (typeof key !== 'string' || key.length === 0) continue;
      const child = spec.elements[key];
      if (!child) continue;
      nodes.push(
        <ElementRenderer
          key={key}
          element={child}
          elementKey={key}
          spec={spec}
          registry={options.registry}
          loading={options.loading}
          fallback={options.fallback}
        />,
      );
    }
    return nodes.length > 0 ? nodes : null;
  }, [slot, spec, options]);
  return rendered;
}

interface ElementRendererProps {
  element: UIElement;
  /** Key of this element in `spec.elements`. */
  elementKey: string;
  spec: Spec;
  registry: ComponentRegistry;
  loading?: boolean;
  fallback?: ComponentRenderer;
}

/**
 * Element renderer component.
 * Memoized to prevent re-rendering all repeat children when state changes.
 */
const ElementRenderer = React.memo(function ElementRenderer({
  element,
  elementKey,
  spec,
  registry,
  loading,
  fallback,
}: ElementRendererProps) {
  const repeatScope = useRepeatScope();
  const { ctx } = useVisibility();
  const { execute } = useActions();
  const { getSnapshot, state: watchState } = useStateStore();
  const functions = useFunctions();

  // Build context with repeat scope and $computed functions
  const fullCtx: PropResolutionContext = useMemo(() => {
    const base: PropResolutionContext = repeatScope
      ? {
          ...ctx,
          repeatItem: repeatScope.item,
          repeatIndex: repeatScope.index,
          repeatBasePath: repeatScope.basePath,
        }
      : { ...ctx };
    base.functions = functions;
    return base;
  }, [ctx, repeatScope, functions]);

  // Evaluate visibility (now supports $item/$index inside repeat scopes)
  const isVisible =
    element.visible === undefined ? true : evaluateVisibility(element.visible, fullCtx);

  // Create emit function that resolves events to action bindings.
  // Must be called before any early return to satisfy Rules of Hooks.
  const onBindings = element.on;
  const emit = useCallback(
    async (eventName: string) => {
      const binding = onBindings?.[eventName];
      if (!binding) return;
      const actionBindings = Array.isArray(binding) ? binding : [binding];
      for (const b of actionBindings) {
        if (!b.params) {
          await execute(b);
          continue;
        }
        // Build a fresh context with live store state so that $state
        // references in later actions see mutations from earlier ones.
        const liveCtx: PropResolutionContext = {
          ...fullCtx,
          stateModel: getSnapshot(),
        };
        const resolved: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(b.params)) {
          resolved[key] = resolveActionParam(val, liveCtx);
        }
        await execute({ ...b, params: resolved });
      }
    },
    [onBindings, execute, fullCtx, getSnapshot],
  );

  // Create on() function that returns an EventHandle with metadata for a specific event.
  const on = useCallback(
    (eventName: string): EventHandle => {
      const binding = onBindings?.[eventName];
      if (!binding) {
        return { emit: () => {}, shouldPreventDefault: false, bound: false };
      }
      const actionBindings = Array.isArray(binding) ? binding : [binding];
      const shouldPreventDefault = actionBindings.some(b => b.preventDefault);
      return {
        emit: () => emit(eventName),
        shouldPreventDefault,
        bound: true,
      };
    },
    [onBindings, emit],
  );

  // Watch effect: fire actions when watched state paths change.
  // Must be called before any early return to satisfy Rules of Hooks.
  //
  // Two refs serve distinct roles:
  // - `stableWatchRef` (useMemo): holds the last emitted values object so we
  //   can return the same reference when watched values haven't changed,
  //   preventing the downstream useEffect from firing on unrelated state updates.
  // - `prevWatchValues` (useEffect): tracks the previous watched-values snapshot
  //   for change detection. Starts as `null` to skip the initial mount.
  const watchConfig = element.watch;
  const prevWatchValues = useRef<Record<string, unknown> | null>(null);
  const stableWatchRef = useRef<Record<string, unknown> | undefined>(undefined);

  const watchedValues = useMemo(() => {
    if (!watchConfig) return undefined;
    const values: Record<string, unknown> = {};
    for (const path of Object.keys(watchConfig)) {
      values[path] = getByPath(watchState, path);
    }
    const prev = stableWatchRef.current;
    if (prev) {
      const keys = Object.keys(values);
      if (keys.length === Object.keys(prev).length && keys.every(k => values[k] === prev[k])) {
        return prev;
      }
    }
    stableWatchRef.current = values;
    return values;
  }, [watchConfig, watchState]);

  useEffect(() => {
    if (!watchConfig || !watchedValues) return;
    const paths = Object.keys(watchConfig);
    if (paths.length === 0) return;

    const prev = prevWatchValues.current;
    prevWatchValues.current = watchedValues;

    // Skip the initial mount — only fire on changes
    if (prev === null) return;

    let cancelled = false;
    void (async () => {
      for (const path of paths) {
        if (cancelled) break;
        if (watchedValues[path] !== prev[path]) {
          const binding = watchConfig[path];
          if (!binding) continue;
          const bindings = Array.isArray(binding) ? binding : [binding];
          for (const b of bindings) {
            if (cancelled) break;
            if (!b.params) {
              await execute(b);
              if (cancelled) break;
              continue;
            }
            const liveCtx: PropResolutionContext = {
              ...fullCtx,
              stateModel: getSnapshot(),
            };
            const resolved: Record<string, unknown> = {};
            for (const [key, val] of Object.entries(b.params)) {
              resolved[key] = resolveActionParam(val, liveCtx);
            }
            await execute({ ...b, params: resolved });
            if (cancelled) break;
          }
        }
      }
    })().catch(console.error);

    return () => {
      cancelled = true;
    };
  }, [watchConfig, watchedValues, execute, fullCtx, getSnapshot]);

  const isRepeatElement = element.repeat !== undefined;

  if (isRepeatElement) {
    return (
      <RepeatElement
        element={element}
        elementKey={elementKey}
        spec={spec}
        registry={registry}
        loading={loading}
        fallback={fallback}
      />
    );
  }

  // Don't render if not visible
  if (!isVisible) {
    return null;
  }

  // Resolve $bindState/$bindItem expressions → bindings map (prop name → state path)
  const rawProps = (element.props ?? {}) as Record<string, unknown>;
  const elementBindings = resolveBindings(rawProps, fullCtx);

  // Resolve dynamic prop expressions ($state, $item, $index, $bindState, $bindItem, $cond/$then/$else)
  const resolvedProps = resolveElementProps(rawProps, fullCtx);

  const resolvedElement =
    resolvedProps !== element.props ? { ...element, props: resolvedProps } : element;

  // Get the component renderer
  const Component = registry[resolvedElement.type] ?? fallback;

  if (!Component) {
    console.warn(`No renderer for component type: ${resolvedElement.type}`);
    return null;
  }

  // ---- Render children ----
  const children = resolvedElement.children?.map(childKey => {
    const childElement = spec.elements[childKey];
    if (!childElement) {
      if (!loading) {
        console.warn(
          `[json-render] Missing element "${childKey}" referenced as child of "${resolvedElement.type}". This element will not render.`,
        );
      }
      return null;
    }
    return (
      <ElementRenderer
        key={childKey}
        element={childElement}
        elementKey={childKey}
        spec={spec}
        registry={registry}
        loading={loading}
        fallback={fallback}
      />
    );
  });

  return (
    <ElementErrorBoundary elementType={resolvedElement.type}>
      <Component
        element={resolvedElement}
        elementKey={elementKey}
        spec={spec}
        emit={emit}
        on={on}
        bindings={elementBindings}
        loading={loading}
      >
        {children}
      </Component>
    </ElementErrorBoundary>
  );
});

// ---------------------------------------------------------------------------
// RepeatElement -- renders the element itself once per item in a state array.
// Used when an element has a `repeat` field.
// ---------------------------------------------------------------------------

function RepeatElement({
  element,
  elementKey,
  spec,
  registry,
  loading,
  fallback,
}: {
  element: UIElement;
  elementKey: string;
  spec: Spec;
  registry: ComponentRegistry;
  loading?: boolean;
  fallback?: ComponentRenderer;
}) {
  const { state } = useStateStore();
  const repeat = element.repeat!;
  const statePath = repeat.statePath;
  const repeatedElement = useMemo(() => {
    const { repeat: _repeat, ...rest } = element;
    return rest as UIElement;
  }, [element]);

  if (repeat.items === undefined && statePath === undefined) {
    return null;
  }

  const items =
    repeat.items ??
    (statePath ? (getByPath(state, statePath) as unknown[] | undefined) : undefined) ??
    [];

  return (
    <>
      {items.map((itemValue, index) => {
        // Use a stable key: prefer key field, fall back to index
        const key =
          repeat.key && typeof itemValue === 'object' && itemValue !== null
            ? String((itemValue as Record<string, unknown>)[repeat.key] ?? index)
            : String(index);

        return (
          <RepeatScopeProvider
            key={key}
            item={itemValue}
            index={index}
            basePath={statePath ? `${statePath}/${index}` : ''}
          >
            <ElementRenderer
              element={repeatedElement}
              elementKey={elementKey}
              spec={spec}
              registry={registry}
              loading={loading}
              fallback={fallback}
            />
          </RepeatScopeProvider>
        );
      })}
    </>
  );
}

/**
 * Main renderer component
 */
export function Renderer({ spec, registry, loading, fallback }: RendererProps) {
  const options = React.useMemo(
    () => ({ registry, loading, fallback }),
    [registry, loading, fallback],
  );

  if (!spec || !spec.root) {
    return null;
  }

  const rootElement = spec.elements[spec.root];
  if (!rootElement) {
    return null;
  }

  return (
    <RendererOptionsContext.Provider value={options}>
      <ElementRenderer
        element={rootElement}
        elementKey={spec.root}
        spec={spec}
        registry={registry}
        loading={loading}
        fallback={fallback}
      />
    </RendererOptionsContext.Provider>
  );
}

/**
 * Props for JSONUIProvider
 */
export interface JSONUIProviderProps {
  /** Component registry */
  registry: ComponentRegistry;
  /**
   * External store (controlled mode). When provided, `initialState` and
   * `onStateChange` are ignored.
   */
  store?: StateStore;
  /** Initial state model (uncontrolled mode) */
  initialState?: Record<string, unknown>;
  /** Action handlers */
  handlers?: Record<string, (params: Record<string, unknown>) => Promise<unknown> | unknown>;
  /** Navigation function */
  navigate?: (path: string) => void;
  /** Custom validation functions */
  validationFunctions?: Record<string, (value: unknown, args?: Record<string, unknown>) => boolean>;
  /** Named functions for `$computed` expressions in props */
  functions?: Record<string, ComputedFunction>;
  /** Callback when state changes (uncontrolled mode) */
  onStateChange?: (changes: Array<{ path: string; value: unknown }>) => void;
  children: ReactNode;
}

/**
 * Combined provider for all JSONUI contexts
 */
export function JSONUIProvider({
  registry: _registry,
  store,
  initialState,
  handlers,
  navigate,
  validationFunctions,
  functions,
  onStateChange,
  children,
}: JSONUIProviderProps) {
  return (
    <StateProvider store={store} initialState={initialState} onStateChange={onStateChange}>
      <VisibilityProvider>
        <ValidationProvider customFunctions={validationFunctions}>
          <ActionProvider handlers={handlers} navigate={navigate}>
            <FunctionsContext.Provider value={functions ?? EMPTY_FUNCTIONS}>
              {children}
              <ConfirmationDialogManager />
            </FunctionsContext.Provider>
          </ActionProvider>
        </ValidationProvider>
      </VisibilityProvider>
    </StateProvider>
  );
}

/**
 * Renders the confirmation dialog when needed
 */
function ConfirmationDialogManager() {
  const { pendingConfirmation, confirm, cancel } = useActions();

  if (!pendingConfirmation?.action.confirm) {
    return null;
  }

  return (
    <ConfirmDialog
      confirm={pendingConfirmation.action.confirm}
      onConfirm={confirm}
      onCancel={cancel}
    />
  );
}
