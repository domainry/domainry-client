import { type CreationItem } from '@/components/ChatMessage/components/cards/MyCreationsCard/parseCreationPaths';
import type { CreationCardReference } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import {
  normalizeMarkdownArtifactDestination,
  transformMarkdownProse,
} from '@verdent/shared/functions';

const MARKDOWN_LINK_RE = /(?<!!)\[([^\]\n]*)\]\(\s*(?:<([^>\n]+)>|([^\n)]*?))\s*\)/g;
const EMPTY_LIST_ITEM_RE = /^\s*(?:[-*+]|\d+\.)?\s*$/;
const TABLE_DELIMITER_CELL_RE = /^\s*:?-{3,}:?\s*$/;

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function normalizeUrl(value: string): string | null {
  try {
    return new URL(value).toString();
  } catch {
    return null;
  }
}

function pathsMatch(left: string, right: string): boolean {
  const normalizedLeft = normalizePath(left);
  const normalizedRight = normalizePath(right);
  return (
    normalizedLeft === normalizedRight ||
    normalizedLeft.endsWith(`/${normalizedRight}`) ||
    normalizedRight.endsWith(`/${normalizedLeft}`)
  );
}

function referenceMatchesDestination(
  reference: CreationCardReference,
  destination: string,
): boolean {
  const destinationPath = normalizeMarkdownArtifactDestination(destination);
  if (reference.path && destinationPath && pathsMatch(reference.path, destinationPath)) {
    return true;
  }
  if (!reference.url) return false;

  const referenceUrl = normalizeUrl(reference.url);
  const destinationUrl = normalizeUrl(destination);
  if (referenceUrl && destinationUrl && referenceUrl === destinationUrl) return true;

  const referencePath = normalizeMarkdownArtifactDestination(reference.url);
  return Boolean(referencePath && destinationPath && pathsMatch(referencePath, destinationPath));
}

function cleanLineAfterLinkRemoval(line: string): string {
  const compact = line
    .replace(/[ \t]+([,.;!?，。；！？])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*[:：]\s*([。.!！?？]?)\s*$/, '$1')
    .trimEnd();
  return EMPTY_LIST_ITEM_RE.test(compact) ? '' : compact;
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split(/(?<!\\)\|/);
}

function isTableDelimiterLine(line: string): boolean {
  if (!line.includes('|')) return false;
  const cells = splitTableCells(line);
  return cells.length > 0 && cells.every(cell => TABLE_DELIMITER_CELL_RE.test(cell));
}

function findTableLineIndexes(lines: string[]): Set<number> {
  const tableLines = new Set<number>();

  for (let index = 1; index < lines.length; index += 1) {
    if (!isTableDelimiterLine(lines[index])) continue;
    if (!lines[index - 1]?.includes('|')) continue;

    tableLines.add(index - 1);
    tableLines.add(index);

    let rowIndex = index + 1;
    while (rowIndex < lines.length && lines[rowIndex]?.trim() && lines[rowIndex]?.includes('|')) {
      tableLines.add(rowIndex);
      rowIndex += 1;
    }
  }

  return tableLines;
}

function stripLinksFromMarkdownSegment(
  markdown: string,
  references: readonly CreationCardReference[],
): string {
  const lines = markdown.split('\n');
  const tableLineIndexes = findTableLineIndexes(lines);

  return lines
    .map((line, index) => {
      if (tableLineIndexes.has(index)) return line;

      let removedLink = false;
      const withoutDuplicateLinks = line.replace(
        MARKDOWN_LINK_RE,
        (
          match,
          _label: string,
          angleDestination: string | undefined,
          destination: string | undefined,
        ) => {
          const target = (angleDestination ?? destination ?? '').trim();
          if (!references.some(reference => referenceMatchesDestination(reference, target))) {
            return match;
          }
          removedLink = true;
          return '';
        },
      );
      return removedLink ? cleanLineAfterLinkRemoval(withoutDuplicateLinks) : line;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

export function stripCreationCardLinksFromMarkdown(
  markdown: string,
  references: readonly CreationCardReference[],
): string {
  if (references.length === 0 || !markdown.includes('](')) return markdown;

  return transformMarkdownProse(markdown, value =>
    stripLinksFromMarkdownSegment(value, references),
  ).trim();
}

export function getMarkdownLinkDeduplicationReferences(
  items: readonly CreationItem[],
): CreationCardReference[] {
  return [...items];
}
