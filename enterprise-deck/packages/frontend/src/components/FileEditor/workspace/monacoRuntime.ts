import { loader } from '@monaco-editor/react';
import { shikiToMonaco } from '@shikijs/monaco';
import * as monaco from 'monaco-editor';
import '../../../monaco-worker';
import { initShikiHighlighter, SUPPORTED_LANGS } from '../../../services/theme/ShikiHighlighter';
import { registerShikiThemes } from '../../../themes';

monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
  noSemanticValidation: true,
  noSyntaxValidation: true,
});

loader.config({ monaco });

async function setupShikiMonaco(): Promise<void> {
  try {
    const highlighter = await initShikiHighlighter();

    for (const lang of SUPPORTED_LANGS) {
      monaco.languages.register({ id: lang });
    }
    shikiToMonaco(highlighter, monaco);
    registerShikiThemes(highlighter);

    monaco.languages.setMonarchTokensProvider('go', {
      tokenizer: { root: [[/./, '']] },
    });
  } catch (error) {
    console.error('[ShikiMonaco] Failed to initialize:', error);
  }
}

let shikiMonacoReady: Promise<void> | undefined;

export function ensureShikiMonacoReady(): Promise<void> {
  shikiMonacoReady ??= setupShikiMonaco();
  return shikiMonacoReady;
}
