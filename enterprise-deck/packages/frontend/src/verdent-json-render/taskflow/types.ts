import type { Spec } from '../core';

import type {
  TaskflowCanvasConfig,
  TaskflowRenderChangedPayload,
  TaskflowRenderEnvelope,
  TaskflowRenderMeta,
  TaskflowRenderValidationStatus,
} from '@verdent/shared';

/**
 * Frontend-specific render envelope that uses the local strongly-typed Spec.
 * The shared envelope uses an inline mirror of Spec to avoid pulling the library into main.
 */
export interface TaskflowRenderSpec {
  version: string;
  style: string;
  target: 'taskflow';
  spec: Spec;
  meta: TaskflowRenderMeta;
}

export function getEnvelopeCanvas(envelope: TaskflowRenderEnvelope): TaskflowCanvasConfig | null {
  return envelope.canvas ?? envelope.spec.canvas ?? null;
}

/**
 * Convert the IPC-transported envelope (with loose elements typing) to
 * the strongly-typed frontend Spec.
 */
export function envelopeToSpec(envelope: TaskflowRenderEnvelope): Spec {
  return envelope.spec as unknown as Spec;
}

export type {
  TaskflowCanvasConfig,
  TaskflowRenderChangedPayload,
  TaskflowRenderEnvelope,
  TaskflowRenderMeta,
  TaskflowRenderValidationStatus,
};
