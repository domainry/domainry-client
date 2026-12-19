/**
 * Add to Chat 功能的类型定义
 */

export interface AddToChatParams {
  filePath: string;
  isDirectory?: boolean;
  startLine?: number;
  endLine?: number;
  code?: string;
  title?: string;
}

/** AI Merge request params */
export interface AIMergeParams {
  filePath: string;
  conflictCount: number;
}
