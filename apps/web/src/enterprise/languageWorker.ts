import ts from 'typescript';

// Only compiler declarations and project buffers are visible to the service.
// No workspace scripts, tsconfig plugins or Node filesystem access.
declare const standardLibraries: Record<string, string>;
const root = '/workspace/';
const files = new Map<string, { snapshot: ts.IScriptSnapshot; version: number }>();
let version = 0;
for (const [name, content] of Object.entries(standardLibraries))
  files.set('/lib/' + name, { snapshot: ts.ScriptSnapshot.fromString(content), version: 0 });

const service = ts.createLanguageService({
  getCompilationSettings: () => ({
    allowJs: true,
    checkJs: true,
    strict: true,
    target: ts.ScriptTarget.ES2024,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    allowImportingTsExtensions: true,
    noEmit: true,
  }),
  getCurrentDirectory: () => root,
  getDefaultLibFileName: () => '/lib/lib.es2024.full.d.ts',
  getScriptFileNames: () => [...files.keys()].filter((path) => path.startsWith(root)),
  getScriptVersion: (path) => String(files.get(path)?.version ?? -1),
  getScriptSnapshot: (path) => files.get(path)?.snapshot,
  fileExists: (path) => files.has(path),
  readFile: (path) => {
    const snapshot = files.get(path)?.snapshot;
    return snapshot?.getText(0, snapshot.getLength());
  },
});

const kinds: Record<string, number> = {
  method: 2,
  function: 3,
  constructor: 4,
  property: 10,
  class: 7,
  interface: 8,
  module: 9,
  enum: 13,
  keyword: 14,
  const: 21,
  type: 25,
  alias: 18,
};
const symbols: Record<string, number> = {
  module: 2,
  class: 5,
  method: 6,
  property: 7,
  constructor: 9,
  enum: 10,
  interface: 11,
  function: 12,
  const: 14,
  type: 26,
};

function query(action: string, file: string, line: number, column: number) {
  const program = service.getProgram();
  const source = program?.getSourceFile(file);
  if (!source) return null;
  function range(source: ts.SourceFile, span: ts.TextSpan) {
    return {
      start: source.getLineAndCharacterOfPosition(span.start),
      end: source.getLineAndCharacterOfPosition(span.start + span.length),
    };
  }
  if (action === 'getDiagnostics') {
    // Without tsconfig and dependency declarations, module resolution and environment
    // errors would be misleading. Include syntax and locally checkable assignments.
    const errors = [
      ...service.getSyntacticDiagnostics(file),
      ...service.getSemanticDiagnostics(file).filter((d) => [2322, 2345, 2367, 2451].includes(d.code)),
    ];
    return errors.slice(0, 100).flatMap((d) =>
      d.start === undefined
        ? []
        : [
            {
              code: d.code,
              source: 'TypeScript',
              severity: d.category === ts.DiagnosticCategory.Error ? 1 : 2,
              range: range(source, { start: d.start, length: d.length ?? 1 }),
              message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
            },
          ],
    );
  }
  if (action === 'getDocumentSymbols') {
    const symbol = (item: ts.NavigationTree): unknown[] => {
      const span = item.spans[0];
      if (!span || !source) return [];
      return [
        {
          name: item.text,
          kind: symbols[item.kind] ?? 13,
          range: range(source, span),
          selectionRange: range(source, item.nameSpan ?? span),
          children: item.childItems?.flatMap(symbol),
        },
      ];
    };
    return service.getNavigationTree(file).childItems?.flatMap(symbol) ?? [];
  }
  if (!Number.isSafeInteger(line) || line < 0 || !Number.isSafeInteger(column) || column < 0) return null;
  const lines = source.getLineStarts();
  const start = lines[line];
  if (start === undefined || start + column >= (lines[line + 1] ?? source.text.length + 1)) return null;
  const offset = start + column;
  if (action === 'getHover') {
    const info = service.getQuickInfoAtPosition(file, offset);
    if (!info) return null;
    return {
      contents: [{ language: 'typescript', value: ts.displayPartsToString(info.displayParts) }],
      range: range(source, info.textSpan),
    };
  }
  if (action === 'getCompletion') {
    const result = service.getCompletionsAtPosition(file, offset, {});
    return (
      result?.entries.map((item) => ({
        label: item.name,
        kind: kinds[item.kind] ?? 6,
        insertText: item.insertText,
      })) ?? []
    );
  }
  const locations =
    action === 'getDefinition'
      ? service.getDefinitionAtPosition(file, offset)
      : service.getReferencesAtPosition(file, offset);
  return (
    locations?.flatMap((loc) => {
      const target = program?.getSourceFile(loc.fileName);
      if (!target || !loc.fileName.startsWith(root)) return [];
      return [{ relativePath: loc.fileName.slice(root.length), range: range(target, loc.textSpan) }];
    }) ?? []
  );
}

self.onmessage = ({ data }) => {
  const { id, action, path, content, line, column } = data;
  const file = root + path;
  try {
    if (action === 'drop') files.delete(file);
    else if (action === 'sync') {
      files.set(file, { snapshot: ts.ScriptSnapshot.fromString(content), version: ++version });
      const imports = ts.preProcessFile(content, true, true).importedFiles.map((item) => item.fileName);
      self.postMessage({ id, result: imports.filter((name) => /^\.{1,2}\//.test(name)).slice(0, 32) });
      return;
    }
    self.postMessage({ id, result: action === 'drop' ? null : query(action, file, line, column) });
  } catch {
    self.postMessage({ id, error: '无法分析当前文档' });
  }
};
