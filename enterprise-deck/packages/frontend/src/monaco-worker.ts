import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

self.MonacoEnvironment = {
  getWorker(_: unknown, label: string) {
    if (label === 'json') {
      return new jsonWorker();
    }
    if (label === 'css' || label === 'scss' || label === 'less') {
      return new cssWorker();
    }
    if (label === 'html' || label === 'handlebars' || label === 'razor') {
      return new htmlWorker();
    }
    if (label === 'typescript' || label === 'javascript') {
      return new tsWorker();
    }
    return new editorWorker();
  },
};

// Disable built-in TypeScript/JavaScript language features to use LSP instead
monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
  noSemanticValidation: true,
  noSyntaxValidation: true,
});
monaco.languages.typescript.typescriptDefaults.setModeConfiguration({
  definitions: false,
  references: false,
  documentHighlights: false,
  rename: false,
  documentSymbols: false,
  completionItems: false,
  hovers: false,
  signatureHelp: false,
  codeActions: false,
  inlayHints: false,
  diagnostics: false,
});
monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
  noSemanticValidation: true,
  noSyntaxValidation: true,
});
monaco.languages.typescript.javascriptDefaults.setModeConfiguration({
  definitions: false,
  references: false,
  documentHighlights: false,
  rename: false,
  documentSymbols: false,
  completionItems: false,
  hovers: false,
  signatureHelp: false,
  codeActions: false,
  inlayHints: false,
  diagnostics: false,
});
