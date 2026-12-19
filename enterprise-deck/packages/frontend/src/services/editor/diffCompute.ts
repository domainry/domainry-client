import { diffLines } from 'diff';

export type DirtyDiffChangeType = 'added' | 'modified' | 'deleted';

export interface DirtyDiffChange {
  type: DirtyDiffChangeType;
  startLine: number;
  endLine: number;
  diffContent?: string;
}

interface RawChange {
  originalStart: number;
  originalEnd: number;
  modifiedStart: number;
  modifiedEnd: number;
}

const DP_SIZE_THRESHOLD = 1700;

export function computeDiff(original: string, current: string): DirtyDiffChange[] {
  const originalLines = original.split('\n');
  const currentLines = current.split('\n');

  const rawChanges =
    originalLines.length + currentLines.length <= DP_SIZE_THRESHOLD
      ? computeRawChangesDP(originalLines, currentLines)
      : computeRawChangesFallback(originalLines, currentLines);

  joinAdjacentChanges(rawChanges, originalLines, currentLines);
  shiftRawChanges(rawChanges, originalLines, currentLines);
  const merged = mergeRawChanges(rawChanges, originalLines, currentLines);
  return merged.map(c => toChange(c, originalLines, currentLines));
}

/**
 * Weighted DP LCS – mirrors VS Code's DefaultLinesDiffComputer scoring:
 *   match score = line.length === 0 ? 0.1 : 1 + Math.log(1 + line.length)
 * Longer lines get higher scores, so the algorithm prefers to keep long
 * identical lines as "unchanged" context rather than short ones (e.g. `}`).
 */
function computeRawChangesDP(originalLines: string[], currentLines: string[]): RawChange[] {
  const N = originalLines.length;
  const M = currentLines.length;

  function matchScore(origLine: string, modLine: string): number {
    if (origLine !== modLine) return -1;
    return modLine.length === 0 ? 0.1 : 1 + Math.log(1 + modLine.length);
  }

  const dp = Array.from({ length: N + 1 }, () => new Float64Array(M + 1));
  for (let i = 1; i <= N; i++) {
    for (let j = 1; j <= M; j++) {
      dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      const s = matchScore(originalLines[i - 1], currentLines[j - 1]);
      if (s >= 0) {
        const candidate = dp[i - 1][j - 1] + s;
        if (candidate > dp[i][j]) dp[i][j] = candidate;
      }
    }
  }

  const matches: Array<{ o: number; m: number }> = [];
  let i = N,
    j = M;
  while (i > 0 && j > 0) {
    const s = matchScore(originalLines[i - 1], currentLines[j - 1]);
    if (s >= 0 && dp[i][j] === dp[i - 1][j - 1] + s) {
      matches.push({ o: i, m: j });
      i--;
      j--;
    } else if (dp[i - 1][j] > dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  matches.reverse();

  return matchesToRawChanges(matches, N, M);
}

/**
 * Fallback for large files: use Myers diff algorithm via the `diff` library.
 */
function computeRawChangesFallback(originalLines: string[], currentLines: string[]): RawChange[] {
  const result = diffLines(originalLines.join('\n'), currentLines.join('\n'));
  const rawChanges: RawChange[] = [];
  let origLine = 1,
    modLine = 1;

  for (let k = 0; k < result.length; k++) {
    const part = result[k];
    const lineCount = part.count ?? 0;
    if (part.removed) {
      const next = result[k + 1];
      if (next?.added) {
        const addedCount = next.count ?? 0;
        rawChanges.push({
          originalStart: origLine,
          originalEnd: origLine + lineCount - 1,
          modifiedStart: modLine,
          modifiedEnd: modLine + addedCount - 1,
        });
        origLine += lineCount;
        modLine += addedCount;
        k++;
      } else {
        rawChanges.push({
          originalStart: origLine,
          originalEnd: origLine + lineCount - 1,
          modifiedStart: modLine,
          modifiedEnd: 0,
        });
        origLine += lineCount;
      }
    } else if (part.added) {
      rawChanges.push({
        originalStart: origLine,
        originalEnd: 0,
        modifiedStart: modLine,
        modifiedEnd: modLine + lineCount - 1,
      });
      modLine += lineCount;
    } else {
      origLine += lineCount;
      modLine += lineCount;
    }
  }
  return rawChanges;
}

function matchesToRawChanges(
  matches: Array<{ o: number; m: number }>,
  N: number,
  M: number,
): RawChange[] {
  const rawChanges: RawChange[] = [];

  let prevO = 0,
    prevM = 0;

  const flush = (endO: number, endM: number) => {
    const origStart = prevO + 1;
    const origEnd = endO - 1;
    const modStart = prevM + 1;
    const modEnd = endM - 1;
    if (origEnd < origStart && modEnd < modStart) return;
    if (origEnd < origStart) {
      rawChanges.push({
        originalStart: origStart,
        originalEnd: 0,
        modifiedStart: modStart,
        modifiedEnd: modEnd,
      });
    } else if (modEnd < modStart) {
      rawChanges.push({
        originalStart: origStart,
        originalEnd: origEnd,
        modifiedStart: modStart,
        modifiedEnd: 0,
      });
    } else {
      rawChanges.push({
        originalStart: origStart,
        originalEnd: origEnd,
        modifiedStart: modStart,
        modifiedEnd: modEnd,
      });
    }
  };

  for (const { o, m } of matches) {
    flush(o, m);
    prevO = o;
    prevM = m;
  }
  flush(N + 1, M + 1);

  return rawChanges;
}

function getIndentation(line: string): number {
  let i = 0;
  while (i < line.length && (line[i] === ' ' || line[i] === '\t')) i++;
  return i;
}

/**
 * Boundary score at gap position `pos` (0-indexed, between lines[pos-1] and lines[pos]).
 * Lower indentation = higher score, mirroring VS Code's LineSequence.getBoundaryScore.
 */
function boundaryScore(lines: string[], pos: number): number {
  const indentBefore = pos === 0 ? 0 : getIndentation(lines[pos - 1]);
  const indentAfter = pos >= lines.length ? 0 : getIndentation(lines[pos]);
  return 1000 - (indentBefore + indentAfter);
}

/**
 * Mirrors VS Code's shiftSequenceDiffs:
 * For pure-add and pure-delete changes, slide the block to the position
 * with the highest indentation boundary score without changing the diff semantics.
 *
 * A pure-add block [start, end) can shift by delta if
 *   currentLines[start + d] === currentLines[end + d]  for d in [0, delta-1]  (shift right)
 *   currentLines[start - d] === currentLines[end - d]  for d in [1, deltaBefore] (shift left)
 */
function shiftRawChanges(
  changes: RawChange[],
  originalLines: string[],
  currentLines: string[],
): void {
  const MAX_SHIFT = 100;

  for (let i = 0; i < changes.length; i++) {
    const change = changes[i];
    const prevChange = i > 0 ? changes[i - 1] : null;
    const nextChange = i < changes.length - 1 ? changes[i + 1] : null;

    if (change.originalEnd === 0) {
      // Pure add: operate on currentLines
      const start = change.modifiedStart - 1; // 0-indexed inclusive start
      const end = change.modifiedEnd; // 0-indexed exclusive end

      const minStart = prevChange ? prevChange.modifiedEnd || prevChange.modifiedStart : 0;
      const maxEnd = nextChange ? nextChange.modifiedStart - 1 : currentLines.length;

      // How far left can we shift?
      let deltaBefore = 1;
      while (
        start - deltaBefore >= minStart &&
        end - deltaBefore >= 0 &&
        currentLines[start - deltaBefore] === currentLines[end - deltaBefore] &&
        deltaBefore < MAX_SHIFT
      ) {
        deltaBefore++;
      }
      deltaBefore--;

      // How far right can we shift?
      let deltaAfter = 0;
      while (
        start + deltaAfter < maxEnd &&
        end + deltaAfter < currentLines.length &&
        currentLines[start + deltaAfter] === currentLines[end + deltaAfter] &&
        deltaAfter < MAX_SHIFT
      ) {
        deltaAfter++;
      }

      if (deltaBefore === 0 && deltaAfter === 0) continue;

      let bestDelta = 0;
      let bestScore = boundaryScore(currentLines, start) + boundaryScore(currentLines, end);

      for (let delta = -deltaBefore; delta <= deltaAfter; delta++) {
        if (delta === 0) continue;
        const score =
          boundaryScore(currentLines, start + delta) + boundaryScore(currentLines, end + delta);
        if (score > bestScore) {
          bestScore = score;
          bestDelta = delta;
        }
      }

      if (bestDelta !== 0) {
        changes[i] = {
          ...change,
          modifiedStart: change.modifiedStart + bestDelta,
          modifiedEnd: change.modifiedEnd + bestDelta,
        };
      }
    } else if (change.modifiedEnd === 0) {
      // Pure delete: operate on originalLines
      const start = change.originalStart - 1;
      const end = change.originalEnd;

      const minStart = prevChange ? prevChange.originalEnd || prevChange.originalStart : 0;
      const maxEnd = nextChange ? nextChange.originalStart - 1 : originalLines.length;

      let deltaBefore = 1;
      while (
        start - deltaBefore >= minStart &&
        end - deltaBefore >= 0 &&
        originalLines[start - deltaBefore] === originalLines[end - deltaBefore] &&
        deltaBefore < MAX_SHIFT
      ) {
        deltaBefore++;
      }
      deltaBefore--;

      let deltaAfter = 0;
      while (
        start + deltaAfter < maxEnd &&
        end + deltaAfter < originalLines.length &&
        originalLines[start + deltaAfter] === originalLines[end + deltaAfter] &&
        deltaAfter < MAX_SHIFT
      ) {
        deltaAfter++;
      }

      if (deltaBefore === 0 && deltaAfter === 0) continue;

      let bestDelta = 0;
      let bestScore = boundaryScore(originalLines, start) + boundaryScore(originalLines, end);

      for (let delta = -deltaBefore; delta <= deltaAfter; delta++) {
        if (delta === 0) continue;
        const score =
          boundaryScore(originalLines, start + delta) + boundaryScore(originalLines, end + delta);
        if (score > bestScore) {
          bestScore = score;
          bestDelta = delta;
        }
      }

      if (bestDelta !== 0) {
        changes[i] = {
          ...change,
          originalStart: change.originalStart + bestDelta,
          originalEnd: change.originalEnd + bestDelta,
        };
      }
    }
  }
}

/**
 * VS Code's removeVeryShortMatchingLinesBetweenDiffs:
 * merge two adjacent changes when the unchanged text between them has
 * ≤ 4 non-whitespace characters AND at least one of the changes is large (>5 lines).
 */
function joinAdjacentChanges(
  changes: RawChange[],
  originalLines: string[],
  _currentLines: string[],
): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 1; i < changes.length; i++) {
      const prev = changes[i - 1];
      const curr = changes[i];

      const prevOrigEnd = prev.originalEnd || prev.originalStart;
      const gapOrigStart = prevOrigEnd + 1;
      const gapOrigEnd = curr.originalStart - 1;

      if (gapOrigStart > gapOrigEnd) continue;

      const gapText = originalLines
        .slice(gapOrigStart - 1, gapOrigEnd)
        .join('\n')
        .replace(/\s/g, '');

      const prevSize =
        Math.max(0, (prev.originalEnd || prev.originalStart) - prev.originalStart + 1) +
        Math.max(0, (prev.modifiedEnd || prev.modifiedStart) - prev.modifiedStart + 1);
      const currSize =
        Math.max(0, (curr.originalEnd || curr.originalStart) - curr.originalStart + 1) +
        Math.max(0, (curr.modifiedEnd || curr.modifiedStart) - curr.modifiedStart + 1);

      if (gapText.length <= 4 && (prevSize > 5 || currSize > 5)) {
        const currOrigEnd = curr.originalEnd || prevOrigEnd;
        const currModEnd = curr.modifiedEnd || prev.modifiedEnd || prev.modifiedStart;
        changes[i - 1] = {
          originalStart: prev.originalStart,
          originalEnd: currOrigEnd,
          modifiedStart: prev.modifiedStart,
          modifiedEnd: currModEnd,
        };
        changes.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
}

function mergeRawChanges(
  changes: RawChange[],
  originalLines: string[],
  _currentLines: string[],
): RawChange[] {
  if (changes.length <= 1) return changes;

  const merged: RawChange[] = [changes[0]];

  for (let i = 1; i < changes.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = changes[i];

    const prevOrigEnd = prev.originalEnd || prev.originalStart;
    const prevModEnd = prev.modifiedEnd || prev.modifiedStart;

    const origGap = curr.originalStart - prevOrigEnd - 1;
    const modGap = curr.modifiedStart - prevModEnd - 1;

    if (origGap === modGap && origGap >= 0 && origGap <= 1) {
      const gapLineNonWs = origGap === 1 ? originalLines[prevOrigEnd].replace(/\s/g, '').length : 0;

      if (gapLineNonWs > 8) {
        merged.push(curr);
        continue;
      }

      const currOrigEnd = curr.originalEnd || prevOrigEnd;
      const currModEnd = curr.modifiedEnd || prevModEnd;

      merged[merged.length - 1] = {
        originalStart: prev.originalStart,
        originalEnd: currOrigEnd,
        modifiedStart: prev.modifiedStart,
        modifiedEnd: currModEnd,
      };
    } else {
      merged.push(curr);
    }
  }

  return merged;
}

function toChange(
  raw: RawChange,
  originalLines: string[],
  currentLines: string[],
): DirtyDiffChange {
  if (raw.originalEnd === 0) {
    const added = currentLines.slice(raw.modifiedStart - 1, raw.modifiedEnd);
    return {
      type: 'added',
      startLine: raw.modifiedStart,
      endLine: raw.modifiedEnd,
      diffContent: formatDiffContent([], added),
    };
  }

  if (raw.modifiedEnd === 0) {
    const removed = originalLines.slice(raw.originalStart - 1, raw.originalEnd);
    return {
      type: 'deleted',
      startLine: raw.modifiedStart > 0 ? raw.modifiedStart : 1,
      endLine: raw.modifiedStart > 0 ? raw.modifiedStart : 1,
      diffContent: formatDiffContent(removed, []),
    };
  }

  const removed = originalLines.slice(raw.originalStart - 1, raw.originalEnd);
  const added = currentLines.slice(raw.modifiedStart - 1, raw.modifiedEnd);
  return {
    type: 'modified',
    startLine: raw.modifiedStart,
    endLine: raw.modifiedEnd,
    diffContent: formatDiffContent(removed, added),
  };
}

function formatDiffContent(removed: string[], added: string[]): string {
  const lines: string[] = [];
  for (const l of removed) lines.push(`- ${l}`);
  for (const l of added) lines.push(`+ ${l}`);
  return `\`\`\`diff\n${lines.join('\n')}\n\`\`\``;
}
