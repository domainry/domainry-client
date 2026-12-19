type DiffStats = { additions: number; deletions: number };

export type TurnWithCheckpointFiles = {
  metadata?: {
    checkpoint?: { files?: Array<{ additions: number; deletions: number }> };
  } | null;
};

export function aggregateManagerTaskDiffStats(turns: TurnWithCheckpointFiles[]): DiffStats | null {
  let additions = 0;
  let deletions = 0;

  for (const turn of turns) {
    const files = turn.metadata?.checkpoint?.files;
    if (!files?.length) continue;

    for (const file of files) {
      additions += file.additions;
      deletions += file.deletions;
    }
  }

  if (additions === 0 && deletions === 0) return null;
  return { additions, deletions };
}