import type { ApplyPatchObjectInput } from '../types/tool.js';

export type ApplyPatchOperation = ApplyPatchObjectInput;

/** Parse every file operation from structured or Codex patch input. */
export function parseApplyPatchInput(
  input: string | ApplyPatchObjectInput,
): ApplyPatchOperation[] {
  if (
    typeof input === 'object' &&
    input !== null &&
    'input' in input &&
    typeof input.input === 'string'
  ) {
    input = input.input;
  }
  if (typeof input === 'object' && input !== null) return [input];

  const operations: ApplyPatchOperation[] = [];
  const lines = input.split(/\r?\n/);
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const section = parseSectionHeader(line);
    if (!section) {
      index += 1;
      continue;
    }

    if (section.type === 'delete_file') {
      operations.push(section);
      index = skipToNextSection(lines, index + 1);
      continue;
    }

    const { diff, endIndex } = extractDiffContent(lines, index + 1);
    operations.push({ ...section, diff });
    index = endIndex;
  }

  return operations;
}

function parseSectionHeader(line: string): ApplyPatchOperation | null {
  const sections = [
    ['*** Add File:', 'create_file'],
    ['*** Update File:', 'update_file'],
    ['*** Delete File:', 'delete_file'],
  ] as const;
  for (const [prefix, type] of sections) {
    if (!line.startsWith(prefix)) continue;
    const path = line.slice(prefix.length).trim();
    return path ? { type, path } : null;
  }
  return null;
}

function isSectionBoundary(line: string): boolean {
  return (
    line.startsWith('*** Add File:') ||
    line.startsWith('*** Update File:') ||
    line.startsWith('*** Delete File:') ||
    line === '*** End Patch'
  );
}

function extractDiffContent(
  lines: string[],
  startIndex: number,
): { diff: string; endIndex: number } {
  const diffLines: string[] = [];
  let index = startIndex;
  while (index < lines.length && !isSectionBoundary(lines[index])) {
    diffLines.push(lines[index]);
    index += 1;
  }
  if (lines[index] === '*** End Patch') index += 1;
  return { diff: diffLines.join('\n'), endIndex: index };
}

function skipToNextSection(lines: string[], startIndex: number): number {
  let index = startIndex;
  while (index < lines.length && !isSectionBoundary(lines[index])) index += 1;
  if (lines[index] === '*** End Patch') index += 1;
  return index;
}
