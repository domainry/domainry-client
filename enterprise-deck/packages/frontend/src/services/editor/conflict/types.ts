/**
 * Conflict resolution types for Git merge conflicts
 */

/** Line range in editor (1-based line numbers) */
export interface LineRange {
  startLine: number;
  endLine: number;
}

/** Represents a single conflict region in the file */
export interface ConflictRegion {
  /** Unique identifier for this conflict */
  id: string;

  /** Full range from <<<<<<< to >>>>>>> (inclusive) */
  fullRange: LineRange;

  /** Range of current (ours) content lines */
  currentRange: LineRange;

  /** Range of incoming (theirs) content lines */
  incomingRange: LineRange;

  /** Line number of the ======= separator */
  separatorLine: number;

  /** Content from current branch (without markers) */
  currentContent: string;

  /** Content from incoming branch (without markers) */
  incomingContent: string;

  /** Label from <<<<<<< marker, e.g. "HEAD" */
  currentLabel: string;

  /** Label from >>>>>>> marker, e.g. "feature-branch" */
  incomingLabel: string;

  /** Whether this conflict has been resolved */
  resolved: boolean;
}

/** Action to resolve a conflict */
export type ConflictAction = 'accept-current' | 'accept-incoming' | 'accept-both';
