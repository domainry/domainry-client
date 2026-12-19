import { $ctx } from '@milkdown/kit/utils';

export interface SelectionInfo {
  startPos: number;
  endPos: number;
  startLine: number;
  endLine: number;
  selectContent: string;
}

export interface InsertToChatState {
  onInsertToChat?: (selection: SelectionInfo) => void;
  onInsertToNewTask?: (selection: SelectionInfo) => void;
}

export const insertToChatCtx = $ctx<InsertToChatState, 'insertToChat'>({}, 'insertToChat');
