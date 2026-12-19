import { FileIcon } from '@/components/FileIcon';
import { relativePath } from '@/platform/common/path';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn } from '@verdent/design';
import { ArrowRightIcon } from '@verdent/design/icons';
import type { GrepContentMatch } from '@verdent/shared';
import { useMemoizedFn } from 'ahooks';
import { observer } from 'mobx-react-lite';
import { useCallback, useMemo, useRef, useState } from 'react';
import AutoSizer from 'react-virtualized-auto-sizer';
import { VariableSizeList as List, type ListChildComponentProps } from 'react-window';

export interface CodeSearchResultListProps {
  matches: GrepContentMatch[];
  basePath: string;
  totalMatches: number;
  shownMatches: number;
  onResultClick: (match: GrepContentMatch) => void;
}

interface GroupedMatches {
  filePath: string;
  matches: GrepContentMatch[];
}

const ROW_HEIGHT = 24;
const FILE_HEADER_HEIGHT = 28;

export const CodeSearchResultList = observer((props: CodeSearchResultListProps) => {
  useLingui();
  const { matches, basePath, totalMatches, onResultClick } = props;

  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(new Set());
  const listRef = useRef<List>(null);

  const groupedMatches = groupMatchesByFile(matches);
  const fileCount = groupedMatches.length;

  const flatItems = useMemo(
    () => buildFlatItems(groupedMatches, collapsedFiles),
    [groupedMatches, collapsedFiles],
  );

  const handleItemClick = useMemoizedFn((item: FlatItem) => {
    if (item.type === 'match') {
      onResultClick(item.match);
    }
  });

  const handleToggleCollapse = useMemoizedFn((filePath: string) => {
    setCollapsedFiles(prev => {
      const next = new Set(prev);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
    listRef.current?.resetAfterIndex(0);
  });

  const getItemSize = useCallback(
    (index: number) => (flatItems[index].type === 'file' ? FILE_HEADER_HEIGHT : ROW_HEIGHT),
    [flatItems],
  );

  return (
    <div className='flex flex-col h-full bg-background-deck-module-background-v2'>
      <div className='flex items-center px-2.5 py-1.5 border-t border-border-clear-10-6-v2'>
        <span className='text-[12px] leading-[18px] text-black-clear-45-v2'>
          {totalMatches} {t`results in`} {fileCount} {t`files`}
        </span>
      </div>
      <div className='flex-1 px-[6px]'>
        <AutoSizer>
          {({ height, width }) => (
            <List
              ref={listRef}
              height={height}
              width={width}
              itemCount={flatItems.length}
              itemSize={getItemSize}
              itemData={{
                items: flatItems,
                basePath,
                collapsedFiles,
                onItemClick: handleItemClick,
                onToggleCollapse: handleToggleCollapse,
              }}
            >
              {ResultRow}
            </List>
          )}
        </AutoSizer>
      </div>
    </div>
  );
});

type FlatItem =
  | { type: 'file'; filePath: string; matchCount: number; isCollapsed: boolean }
  | { type: 'match'; match: GrepContentMatch };

function groupMatchesByFile(matches: GrepContentMatch[]): GroupedMatches[] {
  const groups = new Map<string, GrepContentMatch[]>();

  for (const match of matches) {
    const existing = groups.get(match.filePath);
    if (existing) {
      existing.push(match);
    } else {
      groups.set(match.filePath, [match]);
    }
  }

  return Array.from(groups.entries()).map(([filePath, matches]) => ({
    filePath,
    matches,
  }));
}

function buildFlatItems(groups: GroupedMatches[], collapsedFiles: Set<string>): FlatItem[] {
  const items: FlatItem[] = [];

  for (const group of groups) {
    const isCollapsed = collapsedFiles.has(group.filePath);
    items.push({
      type: 'file',
      filePath: group.filePath,
      matchCount: group.matches.length,
      isCollapsed,
    });

    if (!isCollapsed) {
      for (const match of group.matches) {
        items.push({ type: 'match', match });
      }
    }
  }

  return items;
}

interface RowData {
  items: FlatItem[];
  basePath: string;
  collapsedFiles: Set<string>;
  onItemClick: (item: FlatItem) => void;
  onToggleCollapse: (filePath: string) => void;
}

const ResultRow = ({ index, style, data }: ListChildComponentProps<RowData>) => {
  const { items, basePath, onItemClick, onToggleCollapse } = data;
  const item = items[index];

  if (item.type === 'file') {
    const relPath = relativePath(basePath, item.filePath);
    return (
      <div
        style={style}
        className='flex items-center gap-1 px-3 py-1 bg-black-clear-3-v2 text-black-clear-85-v2 text-xs font-medium sticky top-0 cursor-pointer rounded-[4px] hover:bg-black-clear-6-v2'
        onClick={() => onToggleCollapse(item.filePath)}
      >
        <ArrowRightIcon
          size={12}
          className={cn(
            'text-black-clear-45-v2 flex-shrink-0 transition-transform duration-150',
            !item.isCollapsed && 'rotate-90',
          )}
        />
        <FileIcon path={item.filePath} isDirectory={false} size={14} />
        <span className='truncate flex-1' title={relPath}>
          {relPath}
        </span>
        <span className='px-[5px] py-px bg-black-clear-6-v2 rounded-[12px] text-[11px] leading-[16px] font-semibold text-black-clear-85-v2'>
          {item.matchCount}
        </span>
      </div>
    );
  }

  const { match } = item;
  const { displayContent, hasPrefix, offset } = getMatchContext(match.content, match.matches);
  const highlightedContent = highlightMatches(displayContent, match.matches, hasPrefix, offset);

  return (
    <div
      style={style}
      className='flex items-center gap-1 px-3 hover:bg-black-clear-6-v2 rounded-[4px] cursor-pointer text-xs group'
      onClick={() => onItemClick(item)}
    >
      <div className='w-3 flex-shrink-0 flex justify-center self-stretch'>
        <div className='w-px bg-black-clear-15-v2' />
      </div>
      <span
        className='truncate flex-1 text-black-clear-65-v2 group-hover:text-black-clear-85-v2'
        dangerouslySetInnerHTML={{ __html: highlightedContent }}
      />
      <span className='text-right text-black-clear-45-v2 flex-shrink-0'>{match.lineNumber}</span>
    </div>
  );
};

const CONTEXT_CHARS_BEFORE = 20;

function getMatchContext(
  content: string,
  matches: { start: number; end: number }[] | undefined,
): { displayContent: string; hasPrefix: boolean; offset: number } {
  if (!matches || matches.length === 0) {
    return { displayContent: content.trim(), hasPrefix: false, offset: 0 };
  }

  const firstMatch = matches[0];
  const trimmedContent = content.trimStart();
  const leadingSpaces = content.length - trimmedContent.length;

  const adjustedStart = firstMatch.start - leadingSpaces;

  if (adjustedStart <= CONTEXT_CHARS_BEFORE) {
    return { displayContent: trimmedContent, hasPrefix: false, offset: leadingSpaces };
  }

  const contextStart = Math.max(0, adjustedStart - CONTEXT_CHARS_BEFORE);
  return {
    displayContent: trimmedContent.slice(contextStart),
    hasPrefix: true,
    offset: leadingSpaces + contextStart,
  };
}

function highlightMatches(
  content: string,
  matches: { start: number; end: number }[] | undefined,
  hasPrefix = false,
  offset = 0,
): string {
  let result = hasPrefix ? '<span class="text-black-clear-45-v2">…</span>' : '';

  if (!matches || matches.length === 0) {
    return result + escapeHtml(content);
  }

  const sortedMatches = [...matches].sort((a, b) => a.start - b.start);
  let lastIndex = 0;

  for (const match of sortedMatches) {
    const adjustedStart = match.start - offset;
    const adjustedEnd = match.end - offset;

    if (adjustedEnd <= 0) continue;
    if (adjustedStart >= content.length) continue;

    const effectiveStart = Math.max(adjustedStart, 0);
    const effectiveEnd = Math.min(adjustedEnd, content.length);

    if (effectiveStart > lastIndex) {
      result += escapeHtml(content.slice(lastIndex, effectiveStart));
    }

    result += `<mark class="text-inherit rounded-[2px]" style="background-color: rgba(234,92,0,0.33)">${escapeHtml(content.slice(effectiveStart, effectiveEnd))}</mark>`;
    lastIndex = effectiveEnd;
  }

  if (lastIndex < content.length) {
    result += escapeHtml(content.slice(lastIndex));
  }

  return result;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
