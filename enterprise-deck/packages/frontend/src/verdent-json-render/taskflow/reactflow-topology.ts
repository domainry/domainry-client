import { Position, type Edge, type Node } from '@xyflow/react';
import dagre from 'dagre';

import type { CardProps, TopologyEdgeDef } from './catalog';

const NODE_WIDTH = 240;
const NODE_MIN_HEIGHT = 100;
const LAYER_GAP_Y = 40;
const NODE_GAP_X = 24;

/**
 * A topology node as consumed by the ReactFlow layout — one per Card child
 * of the Topology element. `id` is the element key in spec.elements.
 */
export interface TopologyNodeSpec {
  id: string;
  status: NonNullable<CardProps['status']>;
}

/**
 * A topology edge as consumed by the ReactFlow layout. Extends the wire
 * format `TopologyEdgeDef` — source/target are element keys.
 */
export type TopologyEdgeSpec = TopologyEdgeDef;

export interface ReactFlowTopologyNodeData {
  [key: string]: unknown;
  nodeId: string;
  content: unknown;
  /** Fixed card width in px. Undefined means the card renders at auto width. */
  nodeWidth?: number;
}

export interface ReactFlowTopologyEdgeData {
  [key: string]: unknown;
  isActive: boolean;
  priority: 'primary' | 'secondary';
}

export interface ReactFlowTopologyResult {
  nodes: Array<Node<ReactFlowTopologyNodeData>>;
  edges: Array<Edge<ReactFlowTopologyEdgeData>>;
}

export type ReactFlowTopologyNode = Node<ReactFlowTopologyNodeData, 'topology-card'>;
export type ReactFlowTopologyEdge = Edge<ReactFlowTopologyEdgeData, 'topology'>;

/**
 * Build an adjacency map (source → targets) keyed by element id.
 * Edges whose endpoints are not present in the node set are dropped.
 */
function buildAdjacency(nodeIds: Set<string>, edges: TopologyEdgeSpec[]): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  for (const id of nodeIds) {
    adjacency.set(id, []);
  }
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    adjacency.get(edge.source)!.push(edge.target);
  }
  return adjacency;
}

function canReach(sourceId: string, targetId: string, adjacency: Map<string, string[]>): boolean {
  if (sourceId === targetId) {
    return true;
  }
  const visited = new Set<string>([sourceId]);
  const queue = [...(adjacency.get(sourceId) ?? [])];
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    if (currentId === targetId) {
      return true;
    }
    if (visited.has(currentId)) continue;
    visited.add(currentId);
    queue.push(...(adjacency.get(currentId) ?? []));
  }
  return false;
}

/**
 * Drop transitively-implied edges. For each target node, if an incoming edge
 * A→T is already reachable through another incoming edge B→T (via B→…→A),
 * then A→T is redundant and can be removed without changing the DAG's
 * transitive closure. This keeps the dagre layout clean of visual clutter.
 */
function reduceTransitiveEdges(
  nodeIds: Set<string>,
  edges: TopologyEdgeSpec[],
): TopologyEdgeSpec[] {
  const adjacency = buildAdjacency(nodeIds, edges);

  // Group source ids by target.
  const incomingByTarget = new Map<string, string[]>();
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    const arr = incomingByTarget.get(edge.target) ?? [];
    arr.push(edge.source);
    incomingByTarget.set(edge.target, arr);
  }

  return edges.filter(edge => {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) return false;
    if (edge.source === edge.target) return false;

    const sameTargetSources = incomingByTarget.get(edge.target) ?? [];
    // Redundant if another parent of the same target can reach edge.source
    // (meaning edge.source is an intermediate node on a longer path).
    const isRedundant = sameTargetSources.some(otherSource => {
      if (otherSource === edge.source) return false;
      return canReach(edge.source, otherSource, adjacency);
    });
    return !isRedundant;
  });
}

/**
 * Build the ReactFlow-ready nodes and edges for a Topology.
 *
 * Inputs follow the Node-Link Model: `nodes` and `edges` are separate arrays.
 * Edges reference element keys (same as `nodes[].id`). The function performs:
 *   1. Transitive edge reduction (visual declutter)
 *   2. dagre layout (rankdir=TB) with per-node heights
 *   3. Edge data enrichment (isActive / priority) derived from node status
 */
export function buildReactFlowTopology(
  nodes: TopologyNodeSpec[],
  edges: TopologyEdgeSpec[],
  nodeHeights: Partial<Record<string, number>>,
  nodeContents: Partial<Record<string, unknown>>,
  nodeWidth?: number,
): ReactFlowTopologyResult {
  const nodeIds = new Set(nodes.map(n => n.id));
  const reducedEdges = reduceTransitiveEdges(nodeIds, edges);

  // Dagre requires concrete numbers; use the configured width or fall back to
  // the default constant so auto-width mode still produces a reasonable layout.
  const effectiveNodeWidth = nodeWidth ?? NODE_WIDTH;

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: 'TB',
    nodesep: NODE_GAP_X,
    ranksep: LAYER_GAP_Y,
    marginx: 16,
    marginy: 16,
  });

  for (const node of nodes) {
    graph.setNode(node.id, {
      width: effectiveNodeWidth,
      height: Math.max(nodeHeights[node.id] ?? NODE_MIN_HEIGHT, NODE_MIN_HEIGHT),
    });
  }

  const statusById = new Map(nodes.map(n => [n.id, n.status]));
  const flowEdges: ReactFlowTopologyEdge[] = [];

  for (const edge of reducedEdges) {
    const sourceStatus = statusById.get(edge.source);
    const targetStatus = statusById.get(edge.target);
    const priority: 'primary' | 'secondary' = targetStatus === 'done' ? 'secondary' : 'primary';

    graph.setEdge(edge.source, edge.target);
    flowEdges.push({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'topology',
      animated: edge.animated ?? false,
      label: edge.label,
      data: {
        isActive:
          edge.animated === true ||
          sourceStatus === 'in_progress' ||
          targetStatus === 'in_progress',
        priority,
      },
    });
  }

  dagre.layout(graph);

  const flowNodes: ReactFlowTopologyNode[] = nodes.map(node => {
    const layoutNode = graph.node(node.id);
    const width = layoutNode?.width ?? effectiveNodeWidth;
    const height = layoutNode?.height ?? NODE_MIN_HEIGHT;

    return {
      id: node.id,
      type: 'topology-card',
      draggable: true,
      selectable: true,
      connectable: false,
      position: {
        x: (layoutNode?.x ?? width / 2) - width / 2,
        y: (layoutNode?.y ?? height / 2) - height / 2,
      },
      data: {
        nodeId: node.id,
        content: nodeContents[node.id] ?? null,
        nodeWidth,
      },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
    };
  });

  return { nodes: flowNodes, edges: flowEdges };
}
