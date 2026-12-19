import type { CoordinatorEffect, DomCommitPayload } from '../../types';
import type { EffectQueueResult, EnqueueEffectInput } from './types';

const NO_EFFECT: CoordinatorEffect = { kind: 'none' };

function toDomCommitEffect(payload: DomCommitPayload, id: number): CoordinatorEffect {
  return { kind: 'dom-commit', id, payload };
}

function isWindowShiftPayload(payload: DomCommitPayload): boolean {
  return payload.kind === 'window-shift';
}

export function enqueueCoordinatorEffect(input: EnqueueEffectInput): EffectQueueResult {
  const effect = toDomCommitEffect(input.payload, input.createEffectId());
  const queuedEffects = [...input.queuedEffects];

  if (isWindowShiftPayload(input.payload)) {
    if (
      queuedEffects.length === 0 &&
      input.activeEffect.kind === 'dom-commit' &&
      isWindowShiftPayload(input.activeEffect.payload)
    ) {
      return {
        activeEffect: effect,
        queuedEffects,
      };
    }

    while (queuedEffects.length > 0) {
      const lastEffect = queuedEffects[queuedEffects.length - 1];
      if (lastEffect.kind !== 'dom-commit' || !isWindowShiftPayload(lastEffect.payload)) {
        break;
      }
      queuedEffects.pop();
    }
  }

  if (input.activeEffect.kind === 'none') {
    return {
      activeEffect: effect,
      queuedEffects,
    };
  }

  queuedEffects.push(effect);
  return {
    activeEffect: input.activeEffect,
    queuedEffects,
  };
}

export function shiftCoordinatorEffect(
  queuedEffects: CoordinatorEffect[],
): EffectQueueResult {
  if (queuedEffects.length === 0) {
    return {
      activeEffect: NO_EFFECT,
      queuedEffects: [],
    };
  }

  const [activeEffect, ...remainingEffects] = queuedEffects;
  return {
    activeEffect,
    queuedEffects: remainingEffects,
  };
}
