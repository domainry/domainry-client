/**
 * LspDiagnosticsService - Manages LSP diagnostics display in Monaco Editor
 *
 * Features:
 * - Listens for diagnostics events from backend
 * - Converts LSP diagnostics to Monaco markers
 * - Updates editor decorations (error/warning squiggles)
 */

import * as monaco from 'monaco-editor';
import { ipcEvent } from './IPCService';

interface LspDiagnostic {
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  severity?: number;
  code?: string | number;
  source?: string;
  message: string;
  tags?: number[];
}

interface LspDiagnosticsEvent {
  projectId: number;
  uri: string;
  diagnostics: LspDiagnostic[];
}

class LspDiagnosticsService {
  private disposer?: () => void;
  private diagnosticsCache = new Map<string, LspDiagnostic[]>();

  /**
   * Initialize the diagnostics service
   * Call this once when the application starts
   */
  init(): void {
    if (this.disposer) {
      return;
    }

    this.disposer = ipcEvent.on('lsp:diagnostics', (_event, data: LspDiagnosticsEvent) => {
      this.handleDiagnosticsUpdate(data);
    });

  }

  /**
   * Dispose the diagnostics service
   */
  dispose(): void {
    if (this.disposer) {
      this.disposer();
      this.disposer = undefined;
    }
    this.diagnosticsCache.clear();
  }

  /**
   * Handle diagnostics update from backend
   */
  private handleDiagnosticsUpdate(data: LspDiagnosticsEvent): void {
    const { uri, diagnostics } = data;

    // Update cache
    if (diagnostics.length === 0) {
      this.diagnosticsCache.delete(uri);
    } else {
      this.diagnosticsCache.set(uri, diagnostics);
    }

    // Update Monaco markers
    this.updateMonacoMarkers(uri, diagnostics);
  }

  /**
   * Update Monaco editor markers for a file
   */
  private updateMonacoMarkers(uri: string, diagnostics: LspDiagnostic[]): void {
    const monacoUri = monaco.Uri.parse(uri);
    const model = monaco.editor.getModel(monacoUri);

    if (!model) {
      return;
    }

    const markers = diagnostics.map(d => this.toMonacoMarker(d));
    monaco.editor.setModelMarkers(model, 'lsp', markers);
  }

  /**
   * Convert LSP diagnostic to Monaco marker
   * Note: LSP uses 0-based line/column, Monaco uses 1-based
   */
  private toMonacoMarker(diagnostic: LspDiagnostic): monaco.editor.IMarkerData {
    return {
      startLineNumber: diagnostic.range.start.line + 1,
      startColumn: diagnostic.range.start.character + 1,
      endLineNumber: diagnostic.range.end.line + 1,
      endColumn: diagnostic.range.end.character + 1,
      message: diagnostic.message,
      severity: this.toMonacoSeverity(diagnostic.severity),
      source: diagnostic.source,
      code: diagnostic.code ? String(diagnostic.code) : undefined,
      tags: this.toMonacoTags(diagnostic.tags),
    };
  }

  /**
   * Convert LSP severity to Monaco severity
   * LSP: 1=Error, 2=Warning, 3=Information, 4=Hint
   * Monaco: 8=Error, 4=Warning, 2=Info, 1=Hint
   */
  private toMonacoSeverity(severity?: number): monaco.MarkerSeverity {
    switch (severity) {
      case 1:
        return monaco.MarkerSeverity.Error;
      case 2:
        return monaco.MarkerSeverity.Warning;
      case 3:
        return monaco.MarkerSeverity.Info;
      case 4:
        return monaco.MarkerSeverity.Hint;
      default:
        return monaco.MarkerSeverity.Error;
    }
  }

  /**
   * Convert LSP diagnostic tags to Monaco marker tags
   * LSP DiagnosticTag: 1=Unnecessary, 2=Deprecated
   * Monaco MarkerTag: 1=Unnecessary, 2=Deprecated
   */
  private toMonacoTags(tags?: number[]): monaco.MarkerTag[] | undefined {
    if (!tags || tags.length === 0) return undefined;

    const result: monaco.MarkerTag[] = [];
    for (const tag of tags) {
      switch (tag) {
        case 1:
          result.push(monaco.MarkerTag.Unnecessary);
          break;
        case 2:
          result.push(monaco.MarkerTag.Deprecated);
          break;
      }
    }
    return result.length > 0 ? result : undefined;
  }

  /**
   * Get cached diagnostics for a file
   */
  getDiagnostics(uri: string): LspDiagnostic[] {
    return this.diagnosticsCache.get(uri) ?? [];
  }

  /**
   * Apply cached diagnostics to a newly opened model
   * Call this when a model is opened in the editor
   */
  applyDiagnosticsToModel(model: monaco.editor.ITextModel): void {
    this.init();
    const uri = model.uri.toString();
    const diagnostics = this.diagnosticsCache.get(uri);

    if (diagnostics && diagnostics.length > 0) {
      const markers = diagnostics.map(d => this.toMonacoMarker(d));
      monaco.editor.setModelMarkers(model, 'lsp', markers);
    }
  }

  /**
   * Clear diagnostics for a file
   */
  clearDiagnostics(uri: string): void {
    this.diagnosticsCache.delete(uri);

    const monacoUri = monaco.Uri.parse(uri);
    const model = monaco.editor.getModel(monacoUri);
    if (model) {
      monaco.editor.setModelMarkers(model, 'lsp', []);
    }
  }
}

export const lspDiagnosticsService = new LspDiagnosticsService();
