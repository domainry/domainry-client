import type { CoordinatorPhase } from './types';

const VALID_TRANSITIONS: Record<CoordinatorPhase, CoordinatorPhase[]> = {
  idle: ['awaiting-position-commit', 'awaiting-data', 'awaiting-settle-measure', 'interactive'],
  'awaiting-data': ['awaiting-position-commit', 'awaiting-settle-measure', 'interactive'],
  'awaiting-position-commit': [
    'interactive',
    'awaiting-data',
    'awaiting-settle-measure',
  ],
  'awaiting-settle-measure': ['awaiting-position-commit', 'awaiting-settle-commit', 'interactive'],
  'awaiting-settle-commit': ['interactive', 'awaiting-settle-measure'],
  interactive: ['awaiting-position-commit', 'awaiting-data', 'awaiting-settle-measure'],
};

export function isValidPhaseTransition(from: CoordinatorPhase, to: CoordinatorPhase): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}
