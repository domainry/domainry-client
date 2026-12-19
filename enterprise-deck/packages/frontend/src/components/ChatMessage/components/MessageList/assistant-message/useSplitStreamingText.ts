import { useMemo, useRef } from 'react';

interface StreamingText {
  /** Completed blocks that won't change (separated by safe markdown boundaries) */
  committedBlocks: string[];
  /** Currently streaming content (may be incomplete) */
  streamingContent: string;
}

const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})/;
const MATH_FENCE_OPEN_RE = /^\s*(\${2,})\s*$/;
const BRACKET_MATH_OPEN_RE = /^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+)?\\\[/;
const BRACKET_MATH_CLOSE_RE = /(?:^|[^\\])(?:\\\\)*\\\][ \t]*$/;
const ORDERED_LIST_BLOCK = /^\s*\d+[.)]\s+/;
const UNORDERED_LIST_BLOCK = /^\s*[-*+]\s+/;
const BLOCKQUOTE_BLOCK = /^\s*>/;
const TABLE_BLOCK = /^\s*\|/;
const INDENTED_CONTINUATION_BLOCK = /^(?: {2,}|\t)\S/;
const LIST_INTRO_BLOCK = /:\s*$/;
const REFERENCE_LINK_USAGE = /!?\[[^\]\r\n]+\]\s*\[[^\]\r\n]*\]/;
const REFERENCE_LINK_DEFINITION = /^\s{0,3}\[[^\]\r\n]+\]:/m;

interface StreamingMarkdownSplit {
  committed: string[];
  trailing: string;
}

function isListBlock(block: string): boolean {
  return ORDERED_LIST_BLOCK.test(block) || UNORDERED_LIST_BLOCK.test(block);
}

function isContinuationBlock(block: string): boolean {
  return (
    isListBlock(block) ||
    BLOCKQUOTE_BLOCK.test(block) ||
    TABLE_BLOCK.test(block) ||
    INDENTED_CONTINUATION_BLOCK.test(block)
  );
}

function getLastBlock(pending: string): string {
  const parts = pending.split('\n\n');
  return parts[parts.length - 1] ?? pending;
}

function startsListGroup(current: string, next: string): boolean {
  return LIST_INTRO_BLOCK.test(getLastBlock(current)) && isListBlock(next);
}

function shouldKeepAppending(current: string, next: string, inFence: boolean): boolean {
  if (inFence) return true;
  const currentBlock = getLastBlock(current);
  return isContinuationBlock(currentBlock) && isContinuationBlock(next);
}

function updateFenceState(
  segment: string,
  state: { inFence: boolean; fenceChar: string; fenceCount: number },
): void {
  for (const line of segment.split('\n')) {
    if (!state.inFence) {
      if (BRACKET_MATH_OPEN_RE.test(line)) {
        state.inFence = !BRACKET_MATH_CLOSE_RE.test(line);
        state.fenceChar = state.inFence ? '\\[' : '';
        state.fenceCount = 0;
        continue;
      }
      const openMatch = line.match(FENCE_OPEN_RE) ?? line.match(MATH_FENCE_OPEN_RE);
      if (openMatch) {
        state.inFence = true;
        state.fenceChar = openMatch[1][0];
        state.fenceCount = openMatch[1].length;
      }
      continue;
    }

    const escapedFenceChar = state.fenceChar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const closeRe = state.fenceChar === '\\['
      ? BRACKET_MATH_CLOSE_RE
      : new RegExp(`^\\s*${escapedFenceChar}{${state.fenceCount},}\\s*$`);
    if (closeRe.test(line)) {
      state.inFence = false;
      state.fenceChar = '';
      state.fenceCount = 0;
    }
  }
}

export function splitIntoStreamingMarkdownBlocks(text: string): StreamingMarkdownSplit {
  if (!text) return { committed: [], trailing: '' };
  if (
    REFERENCE_LINK_USAGE.test(text) ||
    REFERENCE_LINK_DEFINITION.test(text)
  ) {
    return { committed: [], trailing: text };
  }

  const segments = text.split('\n\n');
  const blocks: string[] = [];
  let pending = '';
  const fenceState = { inFence: false, fenceChar: '', fenceCount: 0 };

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i] ?? '';
    const previousPending = pending;
    const wasInFence = fenceState.inFence;
    const shouldMerge =
      pending.length > 0 &&
      (startsListGroup(previousPending, segment) || shouldKeepAppending(previousPending, segment, wasInFence));

    if (pending.length === 0 || shouldMerge) {
      pending = pending ? `${pending}\n\n${segment}` : segment;
    } else {
      blocks.push(pending);
      pending = segment;
    }

    updateFenceState(segment, fenceState);

    const isLastSegment = i === segments.length - 1;
    if (!isLastSegment && !fenceState.inFence) {
      const nextSegment = segments[i + 1] ?? '';
      if (!startsListGroup(pending, nextSegment) && !shouldKeepAppending(pending, nextSegment, false)) {
        blocks.push(pending);
        pending = '';
      }
    }
  }

  return {
    committed: blocks,
    trailing: pending,
  };
}

export const fenceAwareSplit = splitIntoStreamingMarkdownBlocks;

export function useSplitStreamingText(text: string, isStreaming: boolean): StreamingText {
  const committedBlocksRef = useRef<string[]>([]);

  const result = useMemo(() => {
    if (!isStreaming) {
      // When not streaming, render as a single block to preserve cross-block markdown semantics
      const blocks = text ? [text] : [];
      committedBlocksRef.current = blocks;
      return { committedBlocks: blocks, streamingContent: '' };
    }

    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    const prevBlocks = committedBlocksRef.current;
    const prevCount = prevBlocks.length;

    // If previous committed blocks no longer match current text, reset
    if (committed.length < prevCount) {
      committedBlocksRef.current = [];
      return { committedBlocks: committedBlocksRef.current, streamingContent: text };
    }

    if (prevCount > 0) {
      const matches = committed.slice(0, prevCount).every((block, i) => block === prevBlocks[i]);
      if (!matches) {
        committedBlocksRef.current = [];
        return { committedBlocks: committedBlocksRef.current, streamingContent: text };
      }
    }

    // Commit new complete blocks if any appeared beyond what we already committed
    if (committed.length > prevCount) {
      committedBlocksRef.current = committed;
    } else if (prevCount > committed.length) {
      committedBlocksRef.current = prevBlocks.slice(0, committed.length);
    }

    // Return stable ref when nothing changed to preserve memoization
    return {
      committedBlocks: committedBlocksRef.current,
      streamingContent: trailing,
    };
  }, [text, isStreaming]);

  return result;
}
