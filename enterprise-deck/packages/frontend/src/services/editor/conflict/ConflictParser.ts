/**
 * ConflictParser - Parse Git conflict markers from file content
 *
 * Detects and extracts conflict regions marked by:
 * - <<<<<<< (start marker with optional label)
 * - ======= (separator)
 * - >>>>>>> (end marker with optional label)
 */

import type { ConflictRegion, LineRange } from './types';

/** Regex patterns for conflict markers (supports both \n and \r\n) */
const CONFLICT_START_PATTERN = /^<<<<<<<\s*(.*)$/;
const CONFLICT_SEPARATOR_PATTERN = /^=======\s*$/;
const CONFLICT_END_PATTERN = /^>>>>>>>\s*(.*)$/;

export class ConflictParser {
  /**
   * Check if content contains any conflict markers
   */
  static hasConflicts(content: string): boolean {
    return content.includes('<<<<<<<') && content.includes('>>>>>>>');
  }

  /**
   * Parse all conflict regions from content
   */
  static parse(content: string): ConflictRegion[] {
    const conflicts: ConflictRegion[] = [];
    // 兼容 Windows (\r\n) 和 Unix (\n) 换行符
    const lines = content.split(/\r?\n/);

    let i = 0;
    let conflictIndex = 0;

    while (i < lines.length) {
      const startMatch = lines[i].match(CONFLICT_START_PATTERN);

      if (startMatch) {
        // 找到冲突开始标记，解析完整的冲突区域
        const conflict = this.parseConflictRegion(lines, i, conflictIndex);
        if (conflict) {
          conflicts.push(conflict);
          conflictIndex++;
          // 跳过已解析的行
          i = conflict.fullRange.endLine;
        }
      }
      i++;
    }

    return conflicts;
  }

  /**
   * Parse a single conflict region starting at given line
   */
  private static parseConflictRegion(
    lines: string[],
    startIndex: number,
    conflictIndex: number,
  ): ConflictRegion | null {
    const startMatch = lines[startIndex].match(CONFLICT_START_PATTERN);
    if (!startMatch) return null;

    const currentLabel = startMatch[1] || 'Current';
    let separatorIndex = -1;
    let endIndex = -1;
    let incomingLabel = 'Incoming';

    // 从开始位置向后查找分隔符和结束标记
    for (let i = startIndex + 1; i < lines.length; i++) {
      if (separatorIndex === -1 && CONFLICT_SEPARATOR_PATTERN.test(lines[i])) {
        separatorIndex = i;
      } else if (separatorIndex !== -1) {
        const endMatch = lines[i].match(CONFLICT_END_PATTERN);
        if (endMatch) {
          endIndex = i;
          incomingLabel = endMatch[1] || 'Incoming';
          break;
        }
      }
    }

    // 验证找到了完整的冲突结构
    if (separatorIndex === -1 || endIndex === -1) {
      return null;
    }

    // 提取 current 和 incoming 内容（不包含 marker 行）
    const currentLines = lines.slice(startIndex + 1, separatorIndex);
    const incomingLines = lines.slice(separatorIndex + 1, endIndex);

    // 行号转换为 1-based（Monaco 使用 1-based 行号）
    const fullRange: LineRange = {
      startLine: startIndex + 1,
      endLine: endIndex + 1,
    };

    const currentRange: LineRange = {
      startLine: startIndex + 2,
      endLine: separatorIndex, // separatorIndex 是 0-based，+1 后是 separator 行，所以 current 到 separator-1
    };

    const incomingRange: LineRange = {
      startLine: separatorIndex + 2,
      endLine: endIndex, // endIndex 是 0-based，+1 后是 end marker 行，所以 incoming 到 end-1
    };

    return {
      id: `conflict-${conflictIndex}`,
      fullRange,
      currentRange,
      incomingRange,
      separatorLine: separatorIndex + 1,
      currentContent: currentLines.join('\n'),
      incomingContent: incomingLines.join('\n'),
      currentLabel,
      incomingLabel,
      resolved: false,
    };
  }

  /**
   * Resolve all conflicts as "current" version
   * Returns file content with all conflict markers replaced by current content
   */
  static resolveAllAsCurrent(content: string): string {
    return this.resolveAllConflicts(content, 'current');
  }

  /**
   * Resolve all conflicts as "incoming" version
   * Returns file content with all conflict markers replaced by incoming content
   */
  static resolveAllAsIncoming(content: string): string {
    return this.resolveAllConflicts(content, 'incoming');
  }

  /**
   * Resolve all conflicts with specified strategy
   */
  private static resolveAllConflicts(content: string, strategy: 'current' | 'incoming'): string {
    const eolMatch = content.match(/\r?\n/);
    const eol = eolMatch ? eolMatch[0] : '\n';
    const lines = content.split(/\r?\n/);
    const resultLines: string[] = [];

    let i = 0;
    while (i < lines.length) {
      const startMatch = lines[i].match(CONFLICT_START_PATTERN);

      if (startMatch) {
        let separatorIndex = -1;
        let endIndex = -1;

        for (let j = i + 1; j < lines.length; j++) {
          if (separatorIndex === -1 && CONFLICT_SEPARATOR_PATTERN.test(lines[j])) {
            separatorIndex = j;
          } else if (separatorIndex !== -1 && CONFLICT_END_PATTERN.test(lines[j])) {
            endIndex = j;
            break;
          }
        }

        if (separatorIndex !== -1 && endIndex !== -1) {
          const contentLines =
            strategy === 'current'
              ? lines.slice(i + 1, separatorIndex)
              : lines.slice(separatorIndex + 1, endIndex);
          resultLines.push(...contentLines);
          i = endIndex + 1;
          continue;
        }
      }

      resultLines.push(lines[i]);
      i++;
    }

    return resultLines.join(eol);
  }
}
