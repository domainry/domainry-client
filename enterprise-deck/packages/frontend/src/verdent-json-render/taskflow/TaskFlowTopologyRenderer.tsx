import type { ReactNode } from 'react';
import { Children, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyNodeChanges,
  Background,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
  type Viewport,
} from '@xyflow/react';

import type { Spec, UIElement } from '../core';

import { ipcService } from '../../services/IPCService';
import type { CardProps, TopologyEdgeDef, TopologyProps } from './catalog';
import { buildTaskflowRenderSessionKey, taskflowRenderStore } from './store';
import { TopologyFlowEdge } from './TopologyFlowEdge';
import { TopologyFlowNode } from './TopologyFlowNode';
import {
  buildReactFlowTopology,
  type ReactFlowTopologyResult,
  type TopologyEdgeSpec,
  type TopologyNodeSpec,
} from './reactflow-topology';

const EMPTY_MESSAGE = 'No topology items configured';
const NODE_TYPES: NodeTypes = {
  'topology-card': TopologyFlowNode,
};
const EDGE_TYPES: EdgeTypes = {
  topology: TopologyFlowEdge,
};

/** Root state key under which per-topology manual layout is persisted. */
const LAYOUT_STATE_ROOT = '__topology_layout__';
/** Debounce window (ms) for flushing position overrides into state. */
const LAYOUT_WRITE_DEBOUNCE_MS = 800;
/** Reserved layout-map key for persisted viewport (pan + zoom). */
const VIEWPORT_KEY = '__viewport__';
/** Bottom padding reserved below the topology canvas (matches parent pb-4). */
const TOPOLOGY_BOTTOM_PADDING_PX = 16;
/** Fallback height when top offset cannot be measured before first paint. */
const TOPOLOGY_FALLBACK_OFFSET_PX = 120;

type NodeLayout = { x: number; y: number };
type ViewportLayout = { x: number; y: number; zoom: number };
type LayoutMap = Record<string, NodeLayout> & { [VIEWPORT_KEY]?: ViewportLayout };

export function shouldPersistTopologyLayout(
  mountedRenderSessionKey: string,
  currentRenderSessionKey: string,
): boolean {
  return mountedRenderSessionKey === currentRenderSessionKey;
}

function isNodeLayout(raw: unknown): raw is NodeLayout {
  if (!raw || typeof raw !== 'object') return false;
  const pos = raw as { x?: unknown; y?: unknown };
  return typeof pos.x === 'number' && typeof pos.y === 'number';
}

function isViewportLayout(raw: unknown): raw is ViewportLayout {
  if (!raw || typeof raw !== 'object') return false;
  const v = raw as { x?: unknown; y?: unknown; zoom?: unknown };
  return typeof v.x === 'number' && typeof v.y === 'number' && typeof v.zoom === 'number';
}

function isLayoutMap(raw: unknown): raw is LayoutMap {
  if (!raw || typeof raw !== 'object') return false;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key === VIEWPORT_KEY) {
      if (!isViewportLayout(value)) return false;
      continue;
    }
    if (!isNodeLayout(value)) return false;
  }
  return true;
}

/**
 * Off-screen probe that measures the rendered Card's real height and keeps
 * it up to date via `ResizeObserver`. The measured height feeds dagre so
 * nodes never overlap when cards grow asynchronously (image load, badge
 * hydration, multi-line text reflow, status transitions …).
 */
function MeasuredTopologyNode({
  nodeId,
  nodeWidth,
  onHeightChange,
  children,
}: {
  nodeId: string;
  nodeWidth?: number;
  onHeightChange: (nodeId: string, height: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const measure = () => {
      onHeightChange(nodeId, Math.ceil(element.getBoundingClientRect().height));
    };
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [nodeId, onHeightChange]);

  return (
    <div
      ref={ref}
      className='absolute left-0 top-0 -z-10 opacity-0 pointer-events-none'
      style={nodeWidth !== undefined ? { width: nodeWidth } : undefined}
      aria-hidden='true'
    >
      {children}
    </div>
  );
}

/**
 * Extract topology nodes and edges from a Topology element.
 *
 * Edge source of truth:
 *   1. New Node-Link Model: `Topology.props.edges` (element-key references)
 *   2. Defensive fallback: derive from legacy `Card.props.dependsOn`
 *      (main process normally migrates this; fallback guards against HMR
 *      hot-reload of stale caches or direct-to-frontend data paths)
 */
function extractTopology(
  element: UIElement<string, TopologyProps>,
  spec: Spec,
): { nodes: TopologyNodeSpec[]; edges: TopologyEdgeSpec[] } {
  const childKeys = Array.isArray(element.children) ? element.children : [];

  // Nodes: only direct Card children.
  const nodes: TopologyNodeSpec[] = [];
  for (const childKey of childKeys) {
    const child = spec.elements[childKey];
    if (!child || child.type !== 'Card') continue;
    const props = (child.props ?? {}) as Partial<CardProps>;
    nodes.push({ id: childKey, status: props.status ?? 'todo' });
  }

  // Edges — prefer the explicit Node-Link Model.
  const topologyProps = (element.props ?? {}) as TopologyProps;
  if (Array.isArray(topologyProps.edges) && topologyProps.edges.length > 0) {
    const nodeIds = new Set(nodes.map(n => n.id));
    const edges: TopologyEdgeSpec[] = [];
    const seen = new Set<string>();
    for (const raw of topologyProps.edges) {
      if (!raw || typeof raw.source !== 'string' || typeof raw.target !== 'string') {
        continue;
      }
      if (!nodeIds.has(raw.source) || !nodeIds.has(raw.target)) continue;
      const id =
        typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : `${raw.source}->${raw.target}`;
      if (seen.has(id)) continue;
      seen.add(id);
      edges.push({
        id,
        source: raw.source,
        target: raw.target,
        ...(raw.label !== undefined ? { label: raw.label } : {}),
        ...(raw.variant !== undefined ? { variant: raw.variant } : {}),
        ...(raw.animated !== undefined ? { animated: raw.animated } : {}),
      });
    }
    return { nodes, edges };
  }

  // Fallback: derive edges from legacy Card.props.dependsOn. Mirrors the
  // main-process migration logic to tolerate unmigrated envelopes.
  const aliasToKey = new Map<string, string>();
  for (const childKey of childKeys) {
    const child = spec.elements[childKey];
    if (!child || child.type !== 'Card') continue;
    aliasToKey.set(childKey, childKey);
    const cardAlias = (child.props as Record<string, unknown> | undefined)?.id;
    if (typeof cardAlias === 'string' && cardAlias.length > 0 && !aliasToKey.has(cardAlias)) {
      aliasToKey.set(cardAlias, childKey);
    }
  }

  const edges: TopologyEdgeSpec[] = [];
  const seen = new Set<string>();
  for (const childKey of childKeys) {
    const child = spec.elements[childKey];
    if (!child || child.type !== 'Card') continue;
    const deps = (child.props as Partial<CardProps> | undefined)?.dependsOn;
    if (!Array.isArray(deps)) continue;
    for (const dep of deps) {
      if (typeof dep !== 'string' || dep.length === 0) continue;
      const sourceKey = aliasToKey.get(dep);
      if (!sourceKey || sourceKey === childKey) continue;
      const id = `${sourceKey}->${childKey}` as TopologyEdgeDef['id'];
      if (seen.has(id)) continue;
      seen.add(id);
      edges.push({ id, source: sourceKey, target: childKey });
    }
  }

  return { nodes, edges };
}

export function TaskFlowTopologyRenderer({
  element,
  elementKey,
  spec,
  children,
}: {
  element: UIElement<string, TopologyProps>;
  elementKey?: string;
  spec: Spec;
  children?: ReactNode;
}) {
  const { visible = true, nodeWidth } = element.props ?? {};
  const [nodeHeights, setNodeHeights] = useState<Partial<Record<string, number>>>({});

  const { nodes: topologyNodes, edges: topologyEdges } = useMemo(
    () => extractTopology(element, spec),
    [element, spec],
  );
  const renderedCards = useMemo(() => Children.toArray(children), [children]);
  const renderedCardMap = useMemo(
    () => new Map(topologyNodes.map((node, index) => [node.id, renderedCards[index] ?? null])),
    [renderedCards, topologyNodes],
  );

  useEffect(() => {
    const nodeIds = new Set(topologyNodes.map(node => node.id));
    setNodeHeights(prev => {
      let changed = false;
      const next: Partial<Record<string, number>> = {};
      for (const [nodeId, height] of Object.entries(prev)) {
        if (!nodeIds.has(nodeId)) {
          changed = true;
          continue;
        }
        next[nodeId] = height;
      }
      return changed ? next : prev;
    });
  }, [topologyNodes]);

  const handleNodeHeightChange = useCallback((nodeId: string, height: number) => {
    setNodeHeights(prev => {
      if (prev[nodeId] === height) {
        return prev;
      }
      return {
        ...prev,
        [nodeId]: height,
      };
    });
  }, []);

  const { nodes, edges } = useMemo(
    () =>
      buildReactFlowTopology(
        topologyNodes,
        topologyEdges,
        nodeHeights,
        Object.fromEntries(renderedCardMap),
        nodeWidth,
      ),
    [topologyNodes, topologyEdges, nodeHeights, renderedCardMap, nodeWidth],
  );

  // Local node state so drag / selection changes survive re-renders. Seeded
  // from the dagre layout; user-dragged positions are preserved across
  // subsequent layout recomputes and persisted to
  // `state.__topology_layout__` through the patch pipeline
  // (patch.json -> data.json) so they survive reloads and can be hand-edited.
  // Topology's element key in `spec.elements` — authoritative identifier for
  // persisting manual layout under `state.__topology_layout__[elementKey]`.
  const topologyKey = elementKey;
  const mountedRenderSessionKeyRef = useRef(
    buildTaskflowRenderSessionKey(taskflowRenderStore.templateId, spec),
  );

  // Persisted layout map for this topology, read from the envelope-backed
  // spec.state. Direct edits to data.json flow in through the same path.
  const persistedLayout = useMemo((): LayoutMap => {
    if (!topologyKey) return {};
    const root = (spec.state as Record<string, unknown> | undefined)?.[LAYOUT_STATE_ROOT] as
      | Record<string, unknown>
      | undefined;
    const raw = root?.[topologyKey];
    return isLayoutMap(raw) ? raw : {};
  }, [spec.state, topologyKey]);

  // Overrides ref is the optimistic local state used to compose flowNodes
  // positions. It starts from the persisted layout, updates instantly on
  // drag (for responsiveness), and is flushed back to the patch pipeline
  // on drag-end (debounced). When the pipeline echoes back an updated
  // spec.state, the effect below re-syncs the ref so the two sources stay
  // consistent — but only when no local drag is pending. This prevents an
  // echo from a previous flush (or a concurrent external data.json edit)
  // from clobbering in-flight drag positions that haven't flushed yet.
  const positionOverridesRef = useRef<LayoutMap>({ ...persistedLayout });

  // Debounce bookkeeping. Declared before the echo-sync effect so the effect
  // can consult `pendingFlushRef` to decide whether to preserve local
  // overrides when a new `persistedLayout` arrives.
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFlushRef = useRef(false);

  const [flowNodes, setFlowNodes] = useState(() =>
    nodes.map(node => {
      const override = positionOverridesRef.current[node.id];
      return override ? { ...node, position: override } : node;
    }),
  );

  useEffect(() => {
    if (pendingFlushRef.current) {
      // Pending local drag exists — keep local overrides on top, only
      // fill in entries for nodes the user hasn't touched.
      positionOverridesRef.current = { ...persistedLayout, ...positionOverridesRef.current };
      return;
    }
    // No in-flight drag — adopt persisted layout as source of truth and
    // re-seed the rendered positions so external edits to data.json
    // (or echoes from just-flushed patches) are reflected immediately.
    positionOverridesRef.current = { ...persistedLayout };
    setFlowNodes(current =>
      current.map(node => {
        const override = persistedLayout[node.id];
        return override ? { ...node, position: override } : node;
      }),
    );
  }, [persistedLayout]);

  useEffect(() => {
    setFlowNodes(
      nodes.map(node => {
        const override = positionOverridesRef.current[node.id];
        return override ? { ...node, position: override } : node;
      }),
    );
  }, [nodes]);

  // Debounced flush of manual layout through applyPatch (template mode) or
  // applyPatchLive (live mode). Coalesces rapid drag-end events (multi-select
  // moves, successive single drags) into a single RFC 6902 patch to avoid
  // flooding patch.json and IPC.
  const flushLayoutNow = useCallback(() => {
    if (!topologyKey || !pendingFlushRef.current) return;
    pendingFlushRef.current = false;
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const currentRoot =
      ((taskflowRenderStore.spec?.state as Record<string, unknown> | undefined)?.[
        LAYOUT_STATE_ROOT
      ] as Record<string, LayoutMap> | undefined) ?? {};
    const nextRoot: Record<string, LayoutMap> = {
      ...currentRoot,
      [topologyKey]: { ...positionOverridesRef.current },
    };
    // `add` at `/__topology_layout__` upserts the whole root map in one op,
    // which avoids per-nested-path bootstrapping issues (RFC 6902 `add`
    // on a nested path requires the parent to exist).
    const patch = [{ op: 'add' as const, path: `/${LAYOUT_STATE_ROOT}`, value: nextRoot }];
    const templateId = taskflowRenderStore.templateId;
    const currentSpec = taskflowRenderStore.spec;
    if (!currentSpec) {
      return;
    }
    const currentRenderSessionKey = buildTaskflowRenderSessionKey(templateId, currentSpec);
    if (!shouldPersistTopologyLayout(mountedRenderSessionKeyRef.current, currentRenderSessionKey)) {
      return;
    }
    if (templateId) {
      void ipcService.taskflowRender.applyPatch(templateId, patch);
    } else {
      void ipcService.taskflowRender.applyPatchLive(patch);
    }
  }, [topologyKey]);

  const scheduleLayoutPersist = useCallback(() => {
    if (!topologyKey) return;
    pendingFlushRef.current = true;
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
    }
    flushTimerRef.current = setTimeout(flushLayoutNow, LAYOUT_WRITE_DEBOUNCE_MS);
  }, [flushLayoutNow, topologyKey]);

  // Flush pending layout when the tab goes hidden so users who close the
  // window mid-drag-sequence don't lose the last move.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushLayoutNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [flushLayoutNow]);

  // Flush pending layout on unmount (component re-mount on template switch,
  // route change, etc.).
  useEffect(
    () => () => {
      flushLayoutNow();
    },
    [flushLayoutNow],
  );

  const handleNodesChange = useCallback((changes: NodeChange[]) => {
    // Keep React Flow's internal state in sync during/after drag. We only
    // persist on drag STOP (onNodeDragStop) to avoid flooding patches during
    // live drag motion.
    setFlowNodes(current => applyNodeChanges(changes, current) as typeof current);
  }, []);

  // Reliable drag-end hook. xyflow v12 emits a `position` change with
  // `dragging: false` through onNodesChange, but it's sometimes skipped for
  // tiny drags; onNodeDragStop always fires and carries the authoritative
  // final position, including for multi-select moves via the `nodes` param.
  const handleNodeDragStop = useCallback(
    (
      _event: unknown,
      _node: unknown,
      draggedNodes: Array<{ id: string; position: { x: number; y: number } }>,
    ) => {
      for (const n of draggedNodes) {
        positionOverridesRef.current[n.id] = { x: n.position.x, y: n.position.y };
      }
      scheduleLayoutPersist();
    },
    [scheduleLayoutPersist],
  );

  // Capture viewport (pan + zoom) after user finishes panning/zooming and
  // persist through the same debounced flush path as node positions.
  const handleViewportChange = useCallback(
    (viewport: Viewport) => {
      positionOverridesRef.current[VIEWPORT_KEY] = {
        x: viewport.x,
        y: viewport.y,
        zoom: viewport.zoom,
      };
      scheduleLayoutPersist();
    },
    [scheduleLayoutPersist],
  );

  // Initial viewport seed for first mount / spec change. Pulled from the
  // persisted layout so reloads restore the exact pan+zoom the user left.
  const initialViewport = useMemo<ViewportLayout | undefined>(() => {
    const raw = persistedLayout[VIEWPORT_KEY];
    return isViewportLayout(raw) ? raw : undefined;
  }, [persistedLayout]);

  const measuredNodes = useMemo(
    () =>
      topologyNodes.map(node => (
        <MeasuredTopologyNode
          key={node.id}
          nodeId={node.id}
          nodeWidth={nodeWidth}
          onHeightChange={handleNodeHeightChange}
        >
          {renderedCardMap.get(node.id)}
        </MeasuredTopologyNode>
      )),
    [handleNodeHeightChange, nodeWidth, renderedCardMap, topologyNodes],
  );

  if (!visible) {
    return null;
  }

  if (topologyNodes.length === 0) {
    return (
      <div className='flex items-center justify-center rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 px-4 py-8 text-[13px] text-[var(--color-black-clear-45-v2)]'>
        {EMPTY_MESSAGE}
      </div>
    );
  }

  return (
    <TopologyCanvasFrame>
      <ReactFlowProvider>
        <TopologyFlow
          flowNodes={flowNodes}
          edges={edges}
          initialViewport={initialViewport}
          onNodesChange={handleNodesChange}
          onNodeDragStop={handleNodeDragStop}
          onViewportChange={handleViewportChange}
        />
      </ReactFlowProvider>
      <div className='pointer-events-none absolute inset-0 overflow-hidden'>{measuredNodes}</div>
      <style>{`
        .tf-topology-dash-flow {
          animation: tf-topology-dash-flow 0.6s linear infinite;
        }
        @keyframes tf-topology-dash-flow {
          to { stroke-dashoffset: -11; }
        }
        @media (prefers-reduced-motion: reduce) {
          .tf-topology-dash-flow { animation: none; }
        }
        .react-flow__attribution {
          display: none;
        }
      `}</style>
    </TopologyCanvasFrame>
  );
}

/**
 * Outer wrapper that owns the canvas's visible height. Measures its own
 * top offset once mounted (plus on window resize) so the canvas fills the
 * remaining viewport area without the previously hard-coded `120px` fudge.
 */
function TopologyCanvasFrame({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [topOffset, setTopOffset] = useState<number>(TOPOLOGY_FALLBACK_OFFSET_PX);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const update = () => {
      const top = el.getBoundingClientRect().top;
      // Guard against transient negative values while the panel is
      // off-screen during route transitions.
      setTopOffset(Math.max(0, Math.round(top)));
    };
    update();
    window.addEventListener('resize', update);
    // Catch ancestor layout changes (Allotment pane resize, sidebar toggle,
    // dynamic header height) that don't fire a window resize event.
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(document.body);
    return () => {
      window.removeEventListener('resize', update);
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      ref={frameRef}
      className='relative mb-3 overflow-hidden rounded-[8px] border-[0.5px] border-border-clear-10-6-v2'
      style={{ height: `calc(100vh - ${topOffset + TOPOLOGY_BOTTOM_PADDING_PX}px)` }}
    >
      {children}
    </div>
  );
}

/**
 * Inner component rendered inside `ReactFlowProvider` so it can call
 * `useReactFlow()` to restore the persisted viewport on mount. Keeping
 * this separate avoids lifting provider state into the outer component.
 */
function TopologyFlow({
  flowNodes,
  edges,
  initialViewport,
  onNodesChange,
  onNodeDragStop,
  onViewportChange,
}: {
  flowNodes: ReactFlowTopologyResult['nodes'];
  edges: ReactFlowTopologyResult['edges'];
  initialViewport: ViewportLayout | undefined;
  onNodesChange: (changes: NodeChange[]) => void;
  onNodeDragStop: (
    event: unknown,
    node: unknown,
    nodes: Array<{ id: string; position: { x: number; y: number } }>,
  ) => void;
  onViewportChange: (viewport: Viewport) => void;
}) {
  const { setViewport } = useReactFlow();
  const hasRestoredRef = useRef(false);

  // Restore persisted viewport once per mount. We intentionally do NOT
  // re-run when `initialViewport` changes after the user has started
  // interacting — subsequent updates are authored by the user via
  // onMoveEnd and would otherwise cause a jarring snap.
  useEffect(() => {
    if (hasRestoredRef.current || !initialViewport) return;
    hasRestoredRef.current = true;
    setViewport({
      x: initialViewport.x,
      y: initialViewport.y,
      zoom: initialViewport.zoom,
    });
  }, [initialViewport, setViewport]);

  const hasInitialViewport = Boolean(initialViewport);

  return (
    <ReactFlow
      nodes={flowNodes}
      onNodesChange={onNodesChange}
      onNodeDragStop={onNodeDragStop}
      onMoveEnd={(_event, viewport) => onViewportChange(viewport)}
      edges={edges.map(edge => ({
        ...edge,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color:
            edge.data?.isActive === true
              ? 'var(--color-black-clear-45-v2)'
              : 'var(--color-black-clear-25-v2)',
        },
      }))}
      nodeTypes={NODE_TYPES}
      edgeTypes={EDGE_TYPES}
      // Only auto-fit when no persisted viewport exists — otherwise
      // fitView would override the restored pan/zoom.
      fitView={!hasInitialViewport}
      fitViewOptions={{ padding: 0.2 }}
      minZoom={0.4}
      maxZoom={1.6}
      nodesConnectable={false}
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={24} size={1} color='var(--color-black-clear-4-v2)' />
    </ReactFlow>
  );
}
