import { $ctx } from '@milkdown/kit/utils';

export interface CodeBlockCommState {
  onMermaidDownload?: (v: any) => void;
  onMermaidPreview?: (v: any) => void;
  isDark?: boolean;
}

export const codeBlockCommCtx = $ctx<CodeBlockCommState, 'codeBlockComm'>({}, 'codeBlockComm');
