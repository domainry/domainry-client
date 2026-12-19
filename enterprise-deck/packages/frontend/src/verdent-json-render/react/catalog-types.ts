import type { ReactNode } from 'react';
import type { StateModel } from '../core';

export type { StateModel };

// =============================================================================
// State Types
// =============================================================================

/**
 * State setter function for updating application state
 */
export type SetState = (
  updater: (prev: Record<string, unknown>) => Record<string, unknown>,
) => void;

// =============================================================================
// Component Types
// =============================================================================

/**
 * Handle returned by the `on()` function for a specific event.
 * Provides metadata about the event binding and a method to fire it.
 *
 * @example
 * ```ts
 * const press = on("press");
 * if (press.shouldPreventDefault) e.preventDefault();
 * press.emit();
 * ```
 */
export interface EventHandle {
  /** Fire the event (resolve action bindings) */
  emit: () => void;
  /** Whether any binding requested preventDefault */
  shouldPreventDefault: boolean;
  /** Whether any handler is bound to this event */
  bound: boolean;
}

/**
 * Catalog-agnostic base type for component render function arguments.
 * Use this when building reusable component libraries (e.g. `@json-render/shadcn`)
 * that are not tied to a specific catalog.
 *
 * @example
 * ```ts
 * const Card = ({ props, children }: BaseComponentProps<{ title?: string }>) => (
 *   <div>{props.title}{children}</div>
 * );
 * ```
 */
export interface BaseComponentProps<P = Record<string, unknown>> {
  props: P;
  children?: ReactNode;
  /** Simple event emitter (shorthand). Fires the event and returns void. */
  emit: (event: string) => void;
  /** Get an event handle with metadata. Use when you need shouldPreventDefault or bound checks. */
  on: (event: string) => EventHandle;
  /**
   * Two-way binding paths resolved from `$bindState` / `$bindItem` expressions.
   * Maps prop name → absolute state path for write-back.
   */
  bindings?: Record<string, string>;
  loading?: boolean;
}

export type ComponentContext<P = Record<string, unknown>> = BaseComponentProps<P>;

export type ComponentFn<P = Record<string, unknown>> = (ctx: ComponentContext<P>) => ReactNode;

export type ActionFn<TParams = Record<string, unknown>> = (
  params: TParams | undefined,
  setState: SetState,
  state: StateModel,
) => Promise<void>;
