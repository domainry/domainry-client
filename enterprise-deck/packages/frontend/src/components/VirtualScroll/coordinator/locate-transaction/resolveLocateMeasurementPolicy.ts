export type LocateTransactionPhase = 'idle' | 'awaiting-data' | 'committing' | 'settling';

export interface ResolveLocateMeasurementPolicyInput {
  phase: LocateTransactionPhase;
}

export interface LocateMeasurementPolicy {
  compensateHeightChanges: boolean;
}

export function resolveLocateMeasurementPolicy(
  input: ResolveLocateMeasurementPolicyInput,
): LocateMeasurementPolicy {
  const isLocateActive = input.phase !== 'idle';
  return {
    compensateHeightChanges: !isLocateActive,
  };
}
