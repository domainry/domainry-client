/**
 * MonacoLspBridge - Registers Monaco language providers that bridge to LSP backend
 *
 * Features:
 * - Hover provider (type information)
 * - Definition provider (go to definition)
 * - References provider (find all references)
 * - Completion provider (code completion)
 * - Document symbol provider (outline)
 *
 * Design:
 * - Providers are registered globally (singleton) for all supported languages
 * - A URI -> projectId mapping is maintained for routing requests to correct project
 * - TextEditorModel registers/unregisters files when opening/closing
 *
 * Note: All coordinates are converted between Monaco (1-based) and LSP (0-based)
 */

import * as monaco from 'monaco-editor';
import { appController } from '../../models/AppController';
import { URI } from '../../platform/common/uri';
import { ipcEvent, ipcService } from '../IPCService';
import { lspDiagnosticsService } from '../LspDiagnosticsService';
import { fileModelResolver } from '../editor/FileModelResolverService';

interface LspRange {
  start: { line: number; character: number };
  end: { line: number; character: number };
}

interface LspLocation {
  uri: string;
  range: LspRange;
  relativePath?: string;
}

interface LspDocumentSymbol {
  name: string;
  kind: number;
  range: LspRange;
  selectionRange: LspRange;
  children?: LspDocumentSymbol[];
}

interface LspCompletionItem {
  label: string | { label: string; detail?: string };
  kind?: number;
  detail?: string;
  documentation?: string | { kind: string; value: string };
  insertText?: string;
}

const LSP_SUPPORTED_LANGUAGES = [
  // TypeScript / JavaScript (tsserver)
  'typescript',
  'javascript',
  'typescriptreact',
  'javascriptreact',
  'tsx', // Shiki 使用的语言 ID
  'jsx', // Shiki 使用的语言 ID
  // Python (pylsp)
  'python',
  // Rust (rust-analyzer)
  'rust',
  // Go (gopls)
  'go',
  // Ruby (solargraph)
  'ruby',
  // C/C++ (clangd)
  'c',
  'cpp',
  // Java (jdtls)
  'java',
  // Kotlin (kotlin-language-server)
  'kotlin',
  // Swift (sourcekit-lsp)
  'swift',
  // Dart (dart language-server)
  'dart',
  // Vue (volar)
  'vue',
  // PHP (intelephense)
  'php',
  // Elixir (elixir-ls)
  'elixir',
  // YAML (yaml-language-server)
  'yaml',
  // Terraform (terraform-ls)
  'terraform',
  'hcl', // Shiki 使用的语言 ID for .tf files
];

type LspStatus = 'loading' | 'ready' | 'unavailable';

class MonacoLspBridgeService {
  private disposables: monaco.IDisposable[] = [];
  private registeredLanguages = new Set<string>();
  private initialized = false;
  private lspStatusDisposer?: () => void;

  // URI -> projectId mapping for routing requests (for file:// URIs)
  private fileProjectMapping = new Map<string, number>();

  // inmemory URI -> { filePath, projectId } mapping (for DiffViewer)
  private inmemoryFileMapping = new Map<string, { filePath: string; projectId: number }>();

  // Track LSP initialization status per project
  private projectLspStatus = new Map<number, LspStatus>();

  // Track LSP errors per project per language
  private projectLspErrors = new Map<number, Map<string, string>>();

  // Track disabled languages per project (autoInstall=false)
  private projectDisabledLanguages = new Map<number, Set<string>>();

  private lspErrorDisposer?: () => void;
  private lspSkippedDisposer?: () => void;

  /**
   * Register a file with its projectId for LSP routing
   * Called by TextEditorModel when opening a file
   */
  registerFile(uri: string, projectId: number): void {
    this.init();
    this.fileProjectMapping.set(uri, projectId);
  }

  /**
   * Unregister a file
   * Called by TextEditorModel when closing a file
   */
  unregisterFile(uri: string): void {
    this.fileProjectMapping.delete(uri);
  }

  /**
   * Get projectId for a file URI
   */
  getProjectId(uri: string): number | undefined {
    return this.fileProjectMapping.get(uri);
  }

  /**
   * Register an inmemory URI with its real file path and projectId
   * Used by DiffViewer to enable LSP features in diff editors
   */
  registerInmemoryFile(inmemoryUri: string, filePath: string, projectId: number): void {
    this.init();
    this.inmemoryFileMapping.set(inmemoryUri, { filePath, projectId });
  }

  /**
   * Unregister an inmemory URI
   */
  unregisterInmemoryFile(inmemoryUri: string): void {
    this.inmemoryFileMapping.delete(inmemoryUri);
  }

  /**
   * Initialize and register all LSP providers
   * Should be called once when the application starts
   */
  init(): void {
    if (this.initialized) {
      return;
    }

    // Register command for opening LSP settings (used in hover links)
    this.disposables.push(
      monaco.editor.registerCommand('lsp.openSettings', (_, language?: string) => {
        this.openSettingsForLanguage(language ?? '');
      }),
    );

    lspDiagnosticsService.init();
    // Listen to LSP status changes from backend
    this.lspStatusDisposer = ipcEvent.on('lsp:status-changed', this.handleLspStatusChanged);
    this.lspErrorDisposer = ipcEvent.on('lsp:install-error', this.handleLspInstallError);
    this.lspSkippedDisposer = ipcEvent.on('lsp:language-skipped', this.handleLspLanguageSkipped);

    for (const lang of LSP_SUPPORTED_LANGUAGES) {
      if (this.registeredLanguages.has(lang)) {
        continue;
      }

      this.registeredLanguages.add(lang);

      this.registerHoverProvider(lang);
      this.registerDefinitionProvider(lang);
      this.registerReferenceProvider(lang);
      this.registerCompletionProvider(lang);
      this.registerDocumentSymbolProvider(lang);
      // Note: Rename provider (F2) is not registered because Monaco's built-in
      // TypeScript language service takes priority. The backend still exposes
      // rename/prepareRename for AI Agent usage via IPC.
    }

    // Note: Monaco editor (standalone) does not support registerWorkspaceSymbolProvider
    // Workspace symbol search (Cmd+T) is a VS Code extension API, not available in Monaco
    // The backend still exposes getWorkspaceSymbols for AI Agent usage via IPC

    this.initialized = true;
  }

  private handleLspStatusChanged = (
    _event: unknown,
    data: { projectId: number; status: LspStatus },
  ): void => {
    this.projectLspStatus.set(data.projectId, data.status);
  };

  private handleLspInstallError = (
    _event: unknown,
    data: { projectId: number; language: string; languageName: string; errorMessage: string },
  ): void => {
    let projectErrors = this.projectLspErrors.get(data.projectId);
    if (!projectErrors) {
      projectErrors = new Map();
      this.projectLspErrors.set(data.projectId, projectErrors);
    }
    projectErrors.set(data.language, data.errorMessage);
  };

  private handleLspLanguageSkipped = (
    _event: unknown,
    data: { projectId: number; language: string; languageName: string },
  ): void => {
    let disabled = this.projectDisabledLanguages.get(data.projectId);
    if (!disabled) {
      disabled = new Set();
      this.projectDisabledLanguages.set(data.projectId, disabled);
    }
    disabled.add(data.language);
  };

  hasError(projectId: number, language?: string): boolean {
    const errors = this.projectLspErrors.get(projectId);
    if (!errors) return false;
    if (language) return errors.has(language);
    return errors.size > 0;
  }

  /**
   * Dispose all providers
   */
  dispose(): void {
    lspDiagnosticsService.dispose();
    this.lspStatusDisposer?.();
    this.lspStatusDisposer = undefined;
    this.lspErrorDisposer?.();
    this.lspErrorDisposer = undefined;
    this.lspSkippedDisposer?.();
    this.lspSkippedDisposer = undefined;
    this.disposables.forEach(d => d.dispose());
    this.disposables = [];
    this.registeredLanguages.clear();
    this.fileProjectMapping.clear();
    this.projectLspStatus.clear();
    this.projectLspErrors.clear();
    this.projectDisabledLanguages.clear();
    this.initialized = false;
  }

  private registerHoverProvider(language: string): void {
    const disposable = monaco.languages.registerHoverProvider(language, {
      provideHover: async (model, position) => {
        const filePath = this.uriToFilePath(model.uri);
        const projectId = this.getProjectIdForUri(model.uri);

        if (!filePath || projectId === undefined) {
          return null;
        }

        // Check LSP status before making requests
        const lspStatus = this.projectLspStatus.get(projectId);
        const languageErrors = this.projectLspErrors.get(projectId);

        if (lspStatus === 'loading') {
          // Check if there are errors for this language
          const error = languageErrors?.get(language);
          if (error) {
            return {
              contents: [
                { value: '❌ **LSP initialization failed**' },
                { value: `Error: ${error.slice(0, 100)}${error.length > 100 ? '…' : ''}` },
                {
                  value: `💡 [Fix this issue](command:lsp.openSettings?${encodeURIComponent(JSON.stringify(language))})`,
                  isTrusted: true,
                },
              ],
            };
          }
          return {
            contents: [
              { value: '⏳ *LSP is initializing...*' },
              { value: 'Go-to-definition may not work yet.' },
            ],
          };
        }
        // If unavailable (no languages or no servers), just return null (no hover)
        if (lspStatus === 'unavailable') {
          // Check if this language is disabled (autoInstall=false)
          const disabled = this.projectDisabledLanguages.get(projectId);
          if (disabled?.has(language)) {
            return {
              contents: [
                { value: '⏸️ *LSP is disabled*' },
                { value: 'Go-to-definition is not available.' },
                {
                  value: `💡 [Enable in Settings](command:lsp.openSettings?${encodeURIComponent(JSON.stringify(language))})`,
                  isTrusted: true,
                },
              ],
            };
          }
          return null;
        }

        try {
          const result = await ipcService.lsp.getHover(
            projectId,
            filePath,
            position.lineNumber - 1,
            position.column - 1,
          );

          if (!result) return null;

          return {
            contents: this.formatHoverContents(result.contents),
            range: result.range ? this.lspRangeToMonaco(result.range) : undefined,
          };
        } catch (err) {
          console.error(`[MonacoLspBridge] provideHover: error`, err);
          return null;
        }
      },
    });
    this.disposables.push(disposable);
  }

  private registerDefinitionProvider(language: string): void {
    const disposable = monaco.languages.registerDefinitionProvider(language, {
      provideDefinition: async (model, position) => {
        const filePath = this.uriToFilePath(model.uri);
        const projectId = this.getProjectIdForUri(model.uri);

        if (!filePath || projectId === undefined) {
          return null;
        }

        try {
          const locations = await ipcService.lsp.getDefinition(
            projectId,
            filePath,
            position.lineNumber - 1,
            position.column - 1,
          );

          if (!locations?.length) {
            return null;
          }

          const monacoLocations = locations.map((loc: LspLocation) => ({
            uri: monaco.Uri.file(this.uriToAbsolutePath(loc.uri)),
            range: this.lspRangeToMonaco(loc.range),
          }));

          const missingUris = monacoLocations
            .map(loc => loc.uri)
            .filter(uri => !monaco.editor.getModel(uri));

          if (missingUris.length > 0) {
            await fileModelResolver.ensureModels(missingUris, projectId);
          }

          return monacoLocations;
        } catch {
          return null;
        }
      },
    });
    this.disposables.push(disposable);
  }

  private registerReferenceProvider(language: string): void {
    const disposable = monaco.languages.registerReferenceProvider(language, {
      provideReferences: async (model, position, _context) => {
        const filePath = this.uriToFilePath(model.uri);
        const projectId = this.getProjectIdForUri(model.uri);

        if (!filePath || projectId === undefined) return null;

        try {
          const locations = await ipcService.lsp.getReferences(
            projectId,
            filePath,
            position.lineNumber - 1,
            position.column - 1,
          );

          if (!locations?.length) return null;

          const monacoLocations = locations.map((loc: LspLocation) => ({
            uri: monaco.Uri.file(this.uriToAbsolutePath(loc.uri)),
            range: this.lspRangeToMonaco(loc.range),
          }));

          const missingUris = monacoLocations
            .map(loc => loc.uri)
            .filter(uri => !monaco.editor.getModel(uri));

          if (missingUris.length > 0) {
            await fileModelResolver.ensureModels(missingUris, projectId);
          }

          return monacoLocations;
        } catch {
          return null;
        }
      },
    });
    this.disposables.push(disposable);
  }

  private registerCompletionProvider(language: string): void {
    const disposable = monaco.languages.registerCompletionItemProvider(language, {
      triggerCharacters: ['.', '/', '"', "'", '@', '<', ':', ' '],

      provideCompletionItems: async (model, position) => {
        const filePath = this.uriToFilePath(model.uri);
        const projectId = this.getProjectIdForUri(model.uri);

        if (!filePath || projectId === undefined) return null;

        try {
          const items = await ipcService.lsp.getCompletion(
            projectId,
            filePath,
            position.lineNumber - 1,
            position.column - 1,
          );

          if (!items?.length) return null;

          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          };

          return {
            suggestions: items.map((item: LspCompletionItem) => ({
              label: typeof item.label === 'string' ? item.label : item.label.label,
              kind: this.lspCompletionKindToMonaco(item.kind),
              insertText:
                item.insertText || (typeof item.label === 'string' ? item.label : item.label.label),
              detail: item.detail,
              documentation: this.formatDocumentation(item.documentation),
              range,
            })),
          };
        } catch {
          return null;
        }
      },
    });
    this.disposables.push(disposable);
  }

  private registerDocumentSymbolProvider(language: string): void {
    const disposable = monaco.languages.registerDocumentSymbolProvider(language, {
      provideDocumentSymbols: async model => {
        const filePath = this.uriToFilePath(model.uri);
        const projectId = this.getProjectIdForUri(model.uri);

        if (!filePath || projectId === undefined) {
          return null;
        }

        try {
          const symbols = await ipcService.lsp.getDocumentSymbols(projectId, filePath);

          if (!symbols?.length) return null;

          return this.convertSymbols(symbols);
        } catch {
          return null;
        }
      },
    });
    this.disposables.push(disposable);
  }

  private convertSymbols(symbols: LspDocumentSymbol[]): monaco.languages.DocumentSymbol[] {
    return symbols.map(sym => ({
      name: sym.name,
      kind: this.lspSymbolKindToMonaco(sym.kind),
      range: this.lspRangeToMonaco(sym.range),
      selectionRange: this.lspRangeToMonaco(sym.selectionRange),
      children: sym.children ? this.convertSymbols(sym.children) : undefined,
      tags: [],
      detail: '',
    }));
  }

  // Helper methods

  private uriToFilePath(uri: monaco.Uri): string | null {
    if (uri.scheme === 'file') {
      return uri.fsPath;
    }

    // For inmemory:// URIs (used by DiffViewer), lookup from mapping
    if (uri.scheme === 'inmemory') {
      const uriStr = uri.toString();
      const info = this.inmemoryFileMapping.get(uriStr);

      if (info) {
        return info.filePath;
      }
    }

    return null;
  }

  /**
   * Get projectId for a URI (supports both file:// and inmemory://)
   */
  private getProjectIdForUri(uri: monaco.Uri): number | undefined {
    const uriStr = uri.toString();

    // Try file:// mapping first
    const projectId = this.fileProjectMapping.get(uriStr);
    if (projectId !== undefined) {
      return projectId;
    }

    // Try inmemory:// mapping
    const info = this.inmemoryFileMapping.get(uriStr);
    return info?.projectId;
  }

  private uriToAbsolutePath(lspUri: string): string {
    try {
      const uri = URI.parse(lspUri);
      const fsPath = uri.fsPath;
      return fsPath;
    } catch {
      // 解析失败时回退到简单处理
      // file:/// 格式：file:// (7 chars) + /path 或 /C:/path
      if (lspUri.startsWith('file:///')) {
        const path = lspUri.slice(7); // 得到 /path 或 /C:/path
        // Windows: /C:/path → C:/path（去掉开头的斜杠）
        if (/^\/[a-zA-Z]:/.test(path)) {
          return path.slice(1);
        }
        return path;
      }
      return lspUri;
    }
  }

  private lspRangeToMonaco(range: LspRange): monaco.IRange {
    return {
      startLineNumber: range.start.line + 1,
      startColumn: range.start.character + 1,
      endLineNumber: range.end.line + 1,
      endColumn: range.end.character + 1,
    };
  }

  private formatHoverContents(contents: unknown): monaco.IMarkdownString[] {
    if (!contents) return [];

    if (typeof contents === 'string') {
      return [{ value: contents }];
    }

    if (Array.isArray(contents)) {
      return contents.map(c => {
        if (typeof c === 'string') {
          return { value: c };
        }
        if (c && typeof c === 'object' && 'value' in c) {
          const cObj = c as { value: string; language?: string };
          return {
            value: cObj.language ? `\`\`\`${cObj.language}\n${cObj.value}\n\`\`\`` : cObj.value,
          };
        }
        return { value: String(c) };
      });
    }

    if (typeof contents === 'object' && contents !== null) {
      const contentObj = contents as { value?: string; kind?: string; language?: string };
      if ('value' in contentObj) {
        return [
          {
            value:
              contentObj.kind === 'markdown'
                ? (contentObj.value ?? '')
                : `\`\`\`${contentObj.language || ''}\n${contentObj.value}\n\`\`\``,
          },
        ];
      }
    }

    return [];
  }

  private formatDocumentation(
    doc: string | { kind: string; value: string } | undefined,
  ): string | monaco.IMarkdownString | undefined {
    if (!doc) return undefined;
    if (typeof doc === 'string') return doc;
    // MarkupContent: { kind: 'markdown' | 'plaintext', value: string }
    if (doc.kind === 'markdown') {
      return { value: doc.value };
    }
    return doc.value;
  }

  private lspCompletionKindToMonaco(kind?: number): monaco.languages.CompletionItemKind {
    const mapping: Record<number, monaco.languages.CompletionItemKind> = {
      1: monaco.languages.CompletionItemKind.Text,
      2: monaco.languages.CompletionItemKind.Method,
      3: monaco.languages.CompletionItemKind.Function,
      4: monaco.languages.CompletionItemKind.Constructor,
      5: monaco.languages.CompletionItemKind.Field,
      6: monaco.languages.CompletionItemKind.Variable,
      7: monaco.languages.CompletionItemKind.Class,
      8: monaco.languages.CompletionItemKind.Interface,
      9: monaco.languages.CompletionItemKind.Module,
      10: monaco.languages.CompletionItemKind.Property,
      11: monaco.languages.CompletionItemKind.Unit,
      12: monaco.languages.CompletionItemKind.Value,
      13: monaco.languages.CompletionItemKind.Enum,
      14: monaco.languages.CompletionItemKind.Keyword,
      15: monaco.languages.CompletionItemKind.Snippet,
      16: monaco.languages.CompletionItemKind.Color,
      17: monaco.languages.CompletionItemKind.File,
      18: monaco.languages.CompletionItemKind.Reference,
      19: monaco.languages.CompletionItemKind.Folder,
      20: monaco.languages.CompletionItemKind.EnumMember,
      21: monaco.languages.CompletionItemKind.Constant,
      22: monaco.languages.CompletionItemKind.Struct,
      23: monaco.languages.CompletionItemKind.Event,
      24: monaco.languages.CompletionItemKind.Operator,
      25: monaco.languages.CompletionItemKind.TypeParameter,
    };
    return kind && mapping[kind] ? mapping[kind] : monaco.languages.CompletionItemKind.Text;
  }

  private lspSymbolKindToMonaco(kind: number): monaco.languages.SymbolKind {
    const mapping: Record<number, monaco.languages.SymbolKind> = {
      1: monaco.languages.SymbolKind.File,
      2: monaco.languages.SymbolKind.Module,
      3: monaco.languages.SymbolKind.Namespace,
      4: monaco.languages.SymbolKind.Package,
      5: monaco.languages.SymbolKind.Class,
      6: monaco.languages.SymbolKind.Method,
      7: monaco.languages.SymbolKind.Property,
      8: monaco.languages.SymbolKind.Field,
      9: monaco.languages.SymbolKind.Constructor,
      10: monaco.languages.SymbolKind.Enum,
      11: monaco.languages.SymbolKind.Interface,
      12: monaco.languages.SymbolKind.Function,
      13: monaco.languages.SymbolKind.Variable,
      14: monaco.languages.SymbolKind.Constant,
      15: monaco.languages.SymbolKind.String,
      16: monaco.languages.SymbolKind.Number,
      17: monaco.languages.SymbolKind.Boolean,
      18: monaco.languages.SymbolKind.Array,
      19: monaco.languages.SymbolKind.Object,
      20: monaco.languages.SymbolKind.Key,
      21: monaco.languages.SymbolKind.Null,
      22: monaco.languages.SymbolKind.EnumMember,
      23: monaco.languages.SymbolKind.Struct,
      24: monaco.languages.SymbolKind.Event,
      25: monaco.languages.SymbolKind.Operator,
      26: monaco.languages.SymbolKind.TypeParameter,
    };
    return mapping[kind] ?? monaco.languages.SymbolKind.Variable;
  }

  openSettingsForLanguage(language: string): void {
    appController.openSettings({
      target: 'lsp',
      search: language,
    });
  }
}

// Singleton instance
export const monacoLspBridge = new MonacoLspBridgeService();

// Also export the class for type usage
export { MonacoLspBridgeService };
