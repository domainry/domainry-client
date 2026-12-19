export type LongRunPulseMissionState = 'PLANNING' | 'EXECUTING' | 'COMPLETED' | 'FAILED';

export type LongRunPulseMilestoneState =
  | 'PENDING'
  | 'PLANNING'
  | 'IMPLEMENTING'
  | 'VERIFYING'
  | 'FIXING'
  | 'SUMMARIZING'
  | 'COMPLETED'
  | 'FAILED';

export type LongRunPulsePhase =
  | 'PLANNING'
  | 'IMPLEMENTING'
  | 'VERIFYING'
  | 'FIXING'
  | 'SUMMARIZING';

export type LongRunPulseCheckState = 'idle' | 'running' | 'passed' | 'failed' | 'blocked';

export type LongRunPulseComplexity = 'low' | 'medium' | 'high';

export interface LongRunPulseCheck {
  id: string;
  label: string;
  state: LongRunPulseCheckState;
  runs?: number;
  passedRuns?: number;
  failedRuns?: number;
  lastRunAt?: string;
  lastError?: string;
}

export interface LongRunPulseMilestone {
  id: string;
  index: number;
  name: string;
  description: string;
  state: LongRunPulseMilestoneState;
  complexity: LongRunPulseComplexity;
  dependsOn: string[];
  acceptanceCriteria: string[];
  currentPhase?: LongRunPulsePhase;
  phasesDone: LongRunPulsePhase[];
  fixAttempts: {
    used: number;
    total: number;
  };
  checks: LongRunPulseCheck[];
  childSessionIds: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface LongRunPulseMission {
  id: string;
  title: string;
  description: string;
  state: LongRunPulseMissionState;
  workspace: string;
  currentMilestoneIndex: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LongRunPulseSnapshot {
  mission: LongRunPulseMission;
  milestones: LongRunPulseMilestone[];
}
