/**
 * Taskflow Render component catalog.
 *
 * Defines the allowed component types and their prop shapes for the
 * taskflow render pipeline. This catalog serves two purposes:
 *
 * 1. Runtime: maps type strings used in the registry
 * 2. Future: will be used for LLM prompt generation and spec validation
 */

import type { CSSProperties } from 'react';
import type { PreviewTaskScript } from '@verdent/main/types';
import type { TopologyEdgeDef } from '@verdent/shared';

export type { TopologyEdgeDef };

export type TaskflowComponentSpec = React.ReactNode;

// ---------------------------------------------------------------------------
// Component prop definitions
// ---------------------------------------------------------------------------

export interface BoardProps {
  title: string;
  style?: CSSProperties;
  className?: string;
}

export interface ColumnProps {
  title?: string;
  style?: CSSProperties;
  className?: string;
}

export interface RowProps {
  gap?: number;
  align?: 'start' | 'center' | 'end' | 'stretch';
  justify?: 'start' | 'center' | 'end' | 'between' | 'around';
  widths?: string[];
  wrap?: boolean;
  style?: CSSProperties;
  className?: string;
}

export interface CardProps {
  id?: string;
  title?: string;
  status?: 'todo' | 'in_progress' | 'done';
  subtitle?: string;
  icon?: string;
  /**
   * @deprecated Use `Topology.props.edges` instead. Retained for backward
   * compatibility with legacy render.json files; the main process migrates
   * `dependsOn` to `Topology.props.edges` on load.
   */
  dependsOn?: string[];
  closable?: boolean;
  taskId?: string;
  footer?: string | TaskflowComponentSpec[];
  headerExtra?: TaskflowComponentSpec[];
  gap?: 'none' | 'sm' | 'md' | 'lg';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  style?: CSSProperties;
  className?: string;
}

export interface BadgeProps {
  label: string;
  variant?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
  style?: CSSProperties;
  className?: string;
}

export interface TagItem {
  key: string;
  label: string;
  icon?: string;
  script?: PreviewTaskScript;
}

export interface TagProps {
  label: string;
  icon?: string;
  script?: PreviewTaskScript;
  description?: string;
  style?: CSSProperties;
  className?: string;
}

/**
 * @deprecated Use `Row` + `Tag` instead.
 */
export interface TagListProps {
  tags: Array<string | TagItem>;
  style?: CSSProperties;
  className?: string;
}

export interface ActionBarAction {
  label: string;
  actionType?: 'view' | 'execute' | 'navigate' | 'prompt';
  metadata?: PreviewTaskScript;
  disabled?: boolean;
}

export interface ButtonProps {
  label: string;
  metadata?: PreviewTaskScript;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  style?: CSSProperties;
  className?: string;
}

/**
 * @deprecated Use `Row` + `Button` instead.
 */
export interface ActionBarProps {
  actions: ActionBarAction[];
  style?: CSSProperties;
  className?: string;
}

export interface TextProps {
  content: string;
  variant?: 'heading' | 'body' | 'caption' | 'code';
  level?: 2 | 3 | 4 | 5;
  size?: 'lg' | 'md' | 'sm' | 'xs';
  weight?: 'bold' | 'semibold' | 'medium';
  divider?: boolean;
  style?: CSSProperties;
  className?: string;
}

export interface ImageProps {
  src: string;
  alt?: string;
  caption?: string;
  maxHeight?: number;
  objectFit?: 'cover' | 'contain';
  borderRadius?: number;
  style?: CSSProperties;
  className?: string;
}

export interface LinkProps {
  href: string;
  text?: string;
  target?: string;
  style?: CSSProperties;
  className?: string;
}

export interface ListItem {
  label: string;
  description?: string;
  status?: 'todo' | 'in_progress' | 'done';
}

export interface ListProps {
  items: ListItem[];
  style?: CSSProperties;
  className?: string;
}

export interface EmptyStateProps {
  message?: string;
  description?: string;
  icon?: 'task' | 'search' | 'filter';
  style?: CSSProperties;
  className?: string;
}

export interface TopologyProps {
  /**
   * Directed edges of the DAG, referencing element keys in `spec.elements`.
   * This is the canonical Node-Link Model; prefer this over the legacy
   * `Card.props.dependsOn` which is migrated on load in the main process.
   */
  edges?: TopologyEdgeDef[];
  visible?: boolean;
  /**
   * Fixed width (px) for each topology node card. When omitted the card
   * renders at its natural content width and dagre falls back to a 240 px
   * estimate for layout calculations.
   */
  nodeWidth?: number;
  style?: CSSProperties;
  className?: string;
}

export interface DataTableColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
}

export interface DataTableProps {
  columns: DataTableColumn[];
  rows: Array<
    Record<
      string,
      | string
      | number
      | {
          text: string;
          variant?: 'success' | 'warning' | 'error' | 'info' | 'muted';
        }
    >
  >;
  caption?: string;
  compact?: boolean;
  columnWidth?: Record<string, string>;
  emptyMessage?: string;
  style?: CSSProperties;
  className?: string;
}

export interface BarChartItem {
  label: string;
  value: number;
  color?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
}

export interface BarChartProps {
  items: BarChartItem[];
  title?: string;
  maxValue?: number;
  showValues?: boolean;
  style?: CSSProperties;
  className?: string;
}

export interface DonutChartSegment {
  label: string;
  value: number;
  color?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
}

export interface DonutChartProps {
  segments: DonutChartSegment[];
  title?: string;
  size?: number;
  strokeWidth?: number;
  showLegend?: boolean;
  style?: CSSProperties;
  className?: string;
}

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  color?: 'info' | 'success' | 'warning' | 'error';
  showValue?: boolean;
  style?: CSSProperties;
  className?: string;
}

export interface TabGroupProps {
  defaultIndex?: number;
  style?: CSSProperties;
  className?: string;
}

export interface TabPanelProps {
  label: string;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// StatCard
// ---------------------------------------------------------------------------

export interface StatCardProps {
  label: string;
  value: string | number;
  trend?: 'up' | 'down' | 'flat';
  trendLabel?: string;
  icon?: string;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

export interface TimelineEvent {
  title: string;
  description?: string;
  timestamp?: string;
  status?: 'todo' | 'in_progress' | 'done';
}

export interface TimelineProps {
  events: TimelineEvent[];
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// Callout
// ---------------------------------------------------------------------------

export interface CalloutProps {
  content: string;
  variant?: 'info' | 'warning' | 'error' | 'success';
  title?: string;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// Accordion
// ---------------------------------------------------------------------------

export interface AccordionItemDef {
  title: string;
  content: string;
}

export interface AccordionProps {
  items: AccordionItemDef[];
  defaultOpen?: number;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// Divider
// ---------------------------------------------------------------------------

export interface DividerProps {
  label?: string;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// CodeBlock
// ---------------------------------------------------------------------------

export interface CodeBlockProps {
  code: string;
  language?: string;
  title?: string;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// LineChart
// ---------------------------------------------------------------------------

export interface LineChartSeries {
  label: string;
  data: number[];
  color?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
}

export interface LineChartProps {
  series: LineChartSeries[];
  labels: string[];
  title?: string;
  showDots?: boolean;
  height?: number;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// StackedBar
// ---------------------------------------------------------------------------

export interface StackedBarSeries {
  label: string;
  values: number[];
  color?: 'info' | 'success' | 'warning' | 'error' | 'neutral';
}

export interface StackedBarProps {
  categories: string[];
  series: StackedBarSeries[];
  title?: string;
  showValues?: boolean;
  showLegend?: boolean;
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// KeyValue
// ---------------------------------------------------------------------------

export interface KeyValueItem {
  key: string;
  value: string;
}

export interface KeyValueProps {
  items: KeyValueItem[];
  layout?: 'vertical' | 'inline';
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// Gauge
// ---------------------------------------------------------------------------

export interface GaugeProps {
  value: number;
  max?: number;
  target?: number;
  label?: string;
  color?: 'info' | 'success' | 'warning' | 'error';
  size?: number;
  style?: CSSProperties;
  className?: string;
}

export interface IframeProps {
  /** HTML content rendered via srcdoc, or a URL (http/https/localhost). */
  src: string;
  /** Iframe height in pixels. Defaults to 400. */
  height?: number;
  /** Accessible title for the iframe. */
  title?: string;
  /** Device preview mode. Wraps iframe in a phone/tablet shell with fixed dimensions. */
  device?: 'mobile' | 'tablet';
  style?: CSSProperties;
  className?: string;
}

// ---------------------------------------------------------------------------
// Allowed component type names — must match the registry keys
// ---------------------------------------------------------------------------

export const ALLOWED_COMPONENT_TYPES = [
  'Board',
  'Column',
  'Row',
  'Card',
  'Badge',
  'Tag',
  'Button',
  'TagList',
  'ActionBar',
  'Text',
  'Image',
  'Link',
  'List',
  'EmptyState',
  'Topology',
  'DataTable',
  'BarChart',
  'DonutChart',
  'ProgressBar',
  'TabGroup',
  'TabPanel',
  'StatCard',
  'Timeline',
  'Callout',
  'Accordion',
  'Divider',
  'CodeBlock',
  'LineChart',
  'StackedBar',
  'KeyValue',
  'Gauge',
  'Iframe',
] as const;

export type AllowedComponentType = (typeof ALLOWED_COMPONENT_TYPES)[number];
