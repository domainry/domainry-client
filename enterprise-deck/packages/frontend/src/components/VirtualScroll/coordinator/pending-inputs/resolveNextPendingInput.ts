import type {
  PendingInputContext,
  PendingInputDecision,
  PendingInputState,
} from './types';

function shouldCompensateHeightEntries(context: PendingInputContext): boolean {
  if (context.heightCompensationOverride !== undefined) {
    return context.heightCompensationOverride;
  }
  return true;
}

export function resolveNextPendingInput(
  state: PendingInputState,
  context: PendingInputContext,
): PendingInputDecision {
  if (context.phase !== 'interactive' || context.hasEffect) {
    return { kind: 'none' };
  }

  if (state.viewData !== null) {
    return { kind: 'view-data', value: state.viewData };
  }

  if (state.viewportMetrics !== null) {
    return { kind: 'viewport-metrics', value: state.viewportMetrics };
  }

  if (state.heightEntries.length > 0) {
    return {
      kind: 'height-entries',
      value: state.heightEntries,
      compensate: shouldCompensateHeightEntries(context),
    };
  }

  if (state.trailingHeight !== null) {
    return { kind: 'trailing-height', value: state.trailingHeight };
  }

  return { kind: 'none' };
}
