import type { ScrollIntent } from '../../engine/VirtualWindowEngine';
import type { CoordinatorEffect, DomCommitPayload, RenderWindow } from '../../types';

export interface BuildDomCommitPayloadInput {
  intent: ScrollIntent;
  renderWindow: RenderWindow;
  computeOffsetTop: (windowStart: number) => number;
}

export interface BuildWindowShiftPayloadInput {
  renderWindow: RenderWindow;
  computeOffsetTop: (windowStart: number) => number;
}

export interface EffectQueueState {
  activeEffect: CoordinatorEffect;
  queuedEffects: CoordinatorEffect[];
}

export interface EffectQueueResult extends EffectQueueState {}

export type EnqueueEffectInput = EffectQueueState & {
  payload: DomCommitPayload;
  createEffectId: () => number;
};
