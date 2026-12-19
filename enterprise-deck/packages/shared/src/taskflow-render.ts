/**
 * Shared types for the Taskflow Render pipeline.
 *
 * These types are intentionally framework-agnostic and do NOT depend on
 * @json-render/core so that both main-process and renderer code can import
 * them without pulling in the full rendering library.
 */

/** Inline mirror of @json-render/core Spec – kept in sync manually. */
export interface TaskflowSpec {
  root: string;
  elements: Record<string, TaskflowUIElement>;
  state?: Record<string, unknown>;
  canvas?: TaskflowCanvasConfig;
}

export interface TaskflowUIElement {
  type: string;
  props?: Record<string, unknown>;
  children?: string[];
  visible?: unknown;
  on?: Record<string, unknown>;
  repeat?: { items?: unknown[]; statePath?: string; key?: string };
  watch?: Record<string, unknown>;
}

/** Canvas-level visual config applied outside the spec tree. */
export interface TaskflowCanvasConfig {
  backgroundImage?: string;
  fontColor?: string;
}

/** Top-level envelope that wraps the spec for file transport. */
export interface TaskflowRenderEnvelope {
  version: string;
  style: string;
  target: 'taskflow';
  /** @deprecated Use spec.canvas instead. Kept for backward compatibility. */
  canvas?: TaskflowCanvasConfig;
  spec: TaskflowSpec;
  meta: TaskflowRenderMeta;
  /** Subscriptions embedded from subscribe.json — present when a template is loaded. */
  subscriptions?: TaskflowSubscription[];
}

export interface TaskflowRenderMeta {
  managerSessionId: string;
  generatedAt: string;
  skillVersion: string;
  /** Optional: which template this snapshot was assembled from. */
  templateId?: string;
}

/** Business data stored in template/<id>/data.json. Merged into spec.state when assembling. */
export interface TemplateDataFile {
  /** Human-readable template name for UI display. */
  name?: string;
  /** ISO 8601 timestamp of last save. */
  savedAt?: string;
  state: Record<string, unknown>;
}

/** Summary returned by listTemplates(). */
export interface TemplateSummary {
  id: string;
  name?: string;
  /** ISO 8601 timestamp from data.json's savedAt field; empty string if unavailable. */
  savedAt: string;
}

/** Validation status reported by the main-process watcher. */
export type TaskflowRenderValidationStatus = 'valid' | 'invalid' | 'missing';

export interface TaskflowPatchAuditInfo {
  updatedAt: string | null;
  count: number;
}

/** Payload emitted over IPC when the render file changes. */
export interface TaskflowRenderChangedPayload {
  envelope: TaskflowRenderEnvelope | null;
  validationStatus: TaskflowRenderValidationStatus;
  patchAudit?: TaskflowPatchAuditInfo | null;
  /** True when taskflow.render.json differs from the saved template's assembled output. */
  hasUnsavedStyleChanges?: boolean;
}

/**
 * Topology edge definition — a single directed edge in a Topology graph.
 *
 * Follows the standard Node-Link Model (JGF/ReactFlow/ELK/Cytoscape.js).
 * `source` and `target` reference element keys in `spec.elements`.
 *
 * This is the successor of the legacy `Card.props.dependsOn` model; the
 * migration from `dependsOn` is performed on load in main process.
 */
export interface TopologyEdgeDef {
  /** Unique edge identifier, typically `${source}->${target}`. */
  id: string;
  /** Element key of the upstream (parent) node. */
  source: string;
  /** Element key of the downstream (dependent) node. */
  target: string;
  /** Optional human-readable label rendered on the edge. */
  label?: string;
  /** Visual variant of the edge stroke. */
  variant?: 'default' | 'dashed' | 'bold';
  /** Whether to animate the edge (e.g. flowing dashes). */
  animated?: boolean;
}

/** Allowed component type names for the taskflow render catalog. */
export type TaskflowComponentType =
  | 'Board'
  | 'Column'
  | 'Row'
  | 'Card'
  | 'Badge'
  | 'Tag'
  | 'TagList'
  | 'Button'
  | 'ActionBar'
  | 'Text'
  | 'Image'
  | 'Link'
  | 'List'
  | 'EmptyState'
  | 'Topology'
  | 'DataTable'
  | 'BarChart'
  | 'DonutChart'
  | 'ProgressBar'
  | 'TabGroup'
  | 'TabPanel'
  | 'StatCard'
  | 'Timeline'
  | 'Callout'
  | 'Accordion'
  | 'Divider'
  | 'CodeBlock'
  | 'LineChart'
  | 'StackedBar'
  | 'KeyValue'
  | 'Gauge'
  | 'Iframe';

// ---------------------------------------------------------------------------
// Subscription System Types (subscribe.json)
// ---------------------------------------------------------------------------

export type TaskflowSubscriptionType =
  | 'bash-poll'
  | 'bash-once'
  | 'file-watch'
  | 'file-hash'
  | 'ipc-event';

export type TaskflowSubscriptionActionType = 'patch' | 'llm-update';

export interface TaskflowBashConfig {
  command: string;
  cwd?: string;
  intervalMs?: number;
}

export interface TaskflowFileConfig {
  paths: string[];
  debounceMs?: number;
}

export interface TaskflowIpcEventConfig {
  events: string[];
}

/** RFC 6902 JSON Patch operation type literals. */
export type TaskflowPatchOp = 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test';

/** RFC 6902 JSON Patch operation, structurally compatible with fast-json-patch Operation. */
export interface TaskflowPatchOperation {
  op: TaskflowPatchOp;
  path: string;
  value?: unknown;
  from?: string;
}

export interface TaskflowSubscriptionAction {
  type: TaskflowSubscriptionActionType;
  ops?: TaskflowPatchOperation[];
  target?: string;
}

export interface TaskflowSubscription {
  id: string;
  type: TaskflowSubscriptionType;
  description?: string;
  disabled?: boolean;
  config: TaskflowBashConfig | TaskflowFileConfig | TaskflowIpcEventConfig;
  action: TaskflowSubscriptionAction;
}

export interface TaskflowSubscribeFile {
  version: '1';
  subscriptions: TaskflowSubscription[];
}
