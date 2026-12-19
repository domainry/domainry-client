import DiffWorker from './diff.worker?worker';
import { t } from '@lingui/core/macro';
import * as monaco from 'monaco-editor';
import type { ModelTransport } from '../../models/modelTransport';
import { ipcService } from '../IPCService';
import type { DirtyDiffChange } from './diffCompute';

const MIN_DEBOUNCE_DELAY = 150;
const MAX_DEBOUNCE_DELAY = 500;
const LARGE_FILE_LINE_THRESHOLD = 50000;

const OVERVIEW_COLORS = {
  added: '#28a745cc',
  modified: '#2188ffcc',
  deleted: '#cb2431cc',
} as const;

const OVERVIEW_COLORS_DARK = {
  added: '#3fb950cc',
  modified: '#58a6ffcc',
  deleted: '#f85149cc',
} as const;

export class DirtyDiffController {
  private decorationCollection!: monaco.editor.IEditorDecorationsCollection;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private indexContent: string | null = null;
  private indexContentLoading = false;
  private changes: DirtyDiffChange[] = [];

  private isNewFile = false;
  private mouseDownDisposable: monaco.IDisposable | null = null;
  private mouseUpDisposable: monaco.IDisposable | null = null;
  private peekZoneId: string | null = null;
  private peekChangeKey: string | null = null;
  private peekDomNode: HTMLElement | null = null;
  private peekChangeIndex = -1;
  private peekDisposables: monaco.IDisposable[] = [];
  private peekOverlayWidget: monaco.editor.IOverlayWidget | null = null;

  private worker!: Worker;
  private requestId = 0;
  private isLargeFile = false;
  private readonly modelUri: string;
  private readonly gitTransport: Pick<ModelTransport, 'git'>['git'];

  constructor(
    private editor: monaco.editor.IStandaloneCodeEditor,
    private projectId: number,
    private workingDir: string,
    private filePath: string,
    transport?: Pick<ModelTransport, 'git'>,
  ) {
    this.gitTransport = transport?.git ?? ipcService.git;
    this.modelUri = editor.getModel()?.uri.toString() ?? '';
    if (!this.modelUri) {
      this.disposed = true;
      return;
    }
    this.decorationCollection = editor.createDecorationsCollection([]);
    this.worker = new DiffWorker();
    this.worker.addEventListener('message', this.onWorkerMessage);
    this.worker.addEventListener('error', this.onWorkerError);
    this.registerListeners();
    void this.loadIndexContent();
  }

  private mouseDownInfo: { lineNumber: number } | null = null;

  private isDirtyDiffGutter(e: monaco.editor.IEditorMouseEvent): boolean {
    if (e.target.type !== monaco.editor.MouseTargetType.GUTTER_LINE_DECORATIONS) {
      return false;
    }
    const cls = e.target.element?.className ?? '';
    if (cls.includes('dirty-diff-gutter-')) {
      return true;
    }
    const lineNumber = e.target.range?.startLineNumber;
    if (!lineNumber) return false;
    return this.changes.some(
      c => lineNumber >= c.startLine && lineNumber <= (c.endLine || c.startLine),
    );
  }

  private registerListeners(): void {
    this.mouseDownDisposable = this.editor.onMouseDown(e => {
      if (!this.isDirtyDiffGutter(e)) {
        return;
      }
      const range = e.target.range;
      if (!range) {
        return;
      }

      this.mouseDownInfo = { lineNumber: range.startLineNumber };
    });

    this.mouseUpDisposable = this.editor.onMouseUp(e => {
      if (!this.mouseDownInfo) {
        return;
      }
      const { lineNumber } = this.mouseDownInfo;
      this.mouseDownInfo = null;

      const range = e.target.range;
      if (!range || range.startLineNumber !== lineNumber) {
        return;
      }
      if (!this.isDirtyDiffGutter(e)) {
        return;
      }

      this.onGutterClick(lineNumber);
    });
  }

  private onGutterClick(lineNumber: number): void {
    let change = this.changes.find(
      c => lineNumber >= c.startLine && lineNumber <= (c.endLine || c.startLine),
    );
    if (!change) {
      const clickTop = this.editor.getTopForLineNumber(lineNumber);
      change = this.changes.find(c => this.editor.getTopForLineNumber(c.startLine) === clickTop);
    }
    if (!change) return;
    const key = this.getChangeKey(change);
    if (this.peekChangeKey === key) {
      this.closePeek();
      return;
    }
    this.editor.revealLineInCenterIfOutsideViewport(lineNumber);
    const index = this.changes.indexOf(change);
    this.openPeek(change, index);
  }

  private getChangeKey(change: DirtyDiffChange): string {
    return `${change.type}:${change.startLine}-${change.endLine}`;
  }

  private parseDiffContent(diffContent?: string): string[] {
    if (!diffContent) return [];
    const cleaned = diffContent
      .replace(/^```diff\n?/i, '')
      .replace(/\n?```$/i, '')
      .trimEnd();
    return cleaned ? cleaned.split('\n') : [];
  }

  private navigatePeek(direction: 'prev' | 'next'): void {
    if (this.changes.length === 0) return;
    let idx = this.peekChangeIndex;
    if (direction === 'prev') {
      idx = idx <= 0 ? this.changes.length - 1 : idx - 1;
    } else {
      idx = idx >= this.changes.length - 1 ? 0 : idx + 1;
    }
    const change = this.changes[idx];
    this.editor.revealLineInCenterIfOutsideViewport(change.startLine);
    this.openPeek(change, idx);
  }

  private revertChange(change: DirtyDiffChange): void {
    const model = this.editor.getModel();
    if (!model || !this.indexContent) return;

    const lines = this.parseDiffContent(change.diffContent);
    const removedLines = lines.filter(l => l.startsWith('-')).map(l => l.slice(2));

    if (change.type === 'added') {
      const range = new monaco.Range(change.startLine, 1, change.endLine + 1, 1);
      model.pushEditOperations([], [{ range, text: '' }], () => null);
    } else if (change.type === 'deleted') {
      const text = `${removedLines.join('\n')}\n`;
      const pos = new monaco.Range(change.startLine + 1, 1, change.startLine + 1, 1);
      model.pushEditOperations([], [{ range: pos, text }], () => null);
    } else {
      const text = `${removedLines.join('\n')}\n`;
      const range = new monaco.Range(change.startLine, 1, change.endLine + 1, 1);
      model.pushEditOperations([], [{ range, text }], () => null);
    }

    this.closePeek();
  }

  private openPeek(change: DirtyDiffChange, index: number): void {
    const model = this.editor.getModel();
    if (!model) return;
    this.closePeek();

    this.peekChangeIndex = index;
    const total = this.changes.length;
    const lines = this.parseDiffContent(change.diffContent);
    const fileName = this.filePath.split('/').pop() ?? this.filePath;

    const lineCount = Math.max(1, lines.length);
    const bodyHeight = Math.min(280, Math.max(24, lineCount * 19));
    const heightInPx = 34 + bodyHeight;

    const container = document.createElement('div');
    container.className = 'dirty-diff-peek';
    container.style.height = `${heightInPx}px`;
    const gutterColors: Record<string, string> = {
      added: '#28a745',
      modified: '#2188ff',
      deleted: '#cb2431',
    };
    container.style.setProperty('--dirty-diff-peek-color', gutterColors[change.type] ?? '#2188ff');
    container.addEventListener('mousedown', e => e.stopPropagation());
    container.addEventListener('click', e => e.stopPropagation());

    const header = document.createElement('div');
    header.className = 'dirty-diff-peek-header';

    const titleSection = document.createElement('div');
    titleSection.className = 'dirty-diff-peek-title';
    const fileNameSpan = document.createElement('span');
    fileNameSpan.className = 'dirty-diff-peek-filename';
    fileNameSpan.textContent = fileName;
    const descSpan = document.createElement('span');
    descSpan.className = 'dirty-diff-peek-desc';
    descSpan.textContent = t`Git Local Changes (Working Tree) - ${index + 1} of ${total} changes`;
    titleSection.appendChild(fileNameSpan);
    titleSection.appendChild(descSpan);
    header.appendChild(titleSection);

    const actions = document.createElement('div');
    actions.className = 'dirty-diff-peek-actions';

    const btnData: [string, string, () => void][] = [
      ['codicon-arrow-up', 'Previous Change', () => this.navigatePeek('prev')],
      ['codicon-arrow-down', 'Next Change', () => this.navigatePeek('next')],
      ['codicon-discard', 'Revert Change', () => this.revertChange(change)],
      ['codicon-close', 'Close', () => this.closePeek()],
    ];
    for (const [icon, title, handler] of btnData) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dirty-diff-peek-action';
      btn.title = title;
      const iconEl = document.createElement('span');
      iconEl.className = `codicon ${icon}`;
      btn.appendChild(iconEl);
      btn.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        handler();
      };
      actions.appendChild(btn);
    }
    header.appendChild(actions);
    container.appendChild(header);

    const body = document.createElement('div');
    body.className = 'dirty-diff-peek-body';
    body.style.height = `${bodyHeight}px`;

    let oldLineNum = change.startLine;
    let newLineNum = change.startLine;

    for (const line of lines) {
      const row = document.createElement('div');
      const isAdded = line.startsWith('+');
      const isRemoved = line.startsWith('-');
      row.className = `dirty-diff-peek-row${isAdded ? ' added' : isRemoved ? ' removed' : ''}`;

      const oldNum = document.createElement('span');
      oldNum.className = 'dirty-diff-peek-linenum';
      const newNum = document.createElement('span');
      newNum.className = 'dirty-diff-peek-linenum';

      if (isAdded) {
        oldNum.textContent = '';
        newNum.textContent = String(newLineNum++);
      } else if (isRemoved) {
        oldNum.textContent = String(oldLineNum++);
        newNum.textContent = '';
      } else {
        oldNum.textContent = String(oldLineNum++);
        newNum.textContent = String(newLineNum++);
      }

      const content = document.createElement('span');
      content.className = 'dirty-diff-peek-content';
      content.textContent = line.length > 1 ? line.slice(2) : line.length > 0 ? line : ' ';

      row.appendChild(oldNum);
      row.appendChild(newNum);
      row.appendChild(content);
      body.appendChild(row);
    }

    if (lines.length === 0) {
      const row = document.createElement('div');
      row.className = 'dirty-diff-peek-row';
      row.textContent = '(No diff preview available)';
      body.appendChild(row);
    }
    container.appendChild(body);

    const afterLineNumber = Math.max(0, Math.min(model.getLineCount(), change.endLine));
    const lineHeight = this.editor.getOption(monaco.editor.EditorOption.lineHeight);
    const heightInLines = Math.ceil(heightInPx / lineHeight);

    const getWidth = (info: monaco.editor.EditorLayoutInfo): number =>
      info.width - info.minimap.minimapWidth - info.verticalScrollbarWidth;

    const getLeft = (info: monaco.editor.EditorLayoutInfo): number =>
      info.minimap.minimapWidth > 0 && info.minimap.minimapLeft === 0
        ? info.minimap.minimapWidth
        : 0;

    const info = this.editor.getLayoutInfo();
    container.style.width = `${getWidth(info)}px`;
    container.style.left = `${getLeft(info)}px`;
    container.style.top = '-1000px';

    const viewZoneDomNode = document.createElement('div');
    viewZoneDomNode.style.overflow = 'hidden';

    this.editor.changeViewZones(accessor => {
      this.peekZoneId = accessor.addZone({
        afterLineNumber,
        heightInLines,
        domNode: viewZoneDomNode,
        onDomNodeTop: (top: number) => {
          container.style.top = `${top}px`;
        },
        onComputedHeight: (height: number) => {
          container.style.height = `${height}px`;
          body.style.height = `${height - 34}px`;
        },
      });

      const widgetId = `dirty-diff-peek-${this.peekZoneId}`;
      this.peekOverlayWidget = {
        getId: () => widgetId,
        getDomNode: () => container,
        getPosition: () => null,
      };
      this.editor.addOverlayWidget(this.peekOverlayWidget);
    });

    this.peekDomNode = container;
    this.peekChangeKey = this.getChangeKey(change);

    this.peekDisposables.push(
      this.editor.onDidLayoutChange((layoutInfo: monaco.editor.EditorLayoutInfo) => {
        container.style.width = `${getWidth(layoutInfo)}px`;
        container.style.left = `${getLeft(layoutInfo)}px`;
      }),
    );
  }

  private closePeek(): void {
    for (const d of this.peekDisposables) d.dispose();
    this.peekDisposables = [];
    if (this.peekOverlayWidget) {
      this.editor.removeOverlayWidget(this.peekOverlayWidget);
      this.peekOverlayWidget = null;
    }
    if (this.peekZoneId) {
      this.editor.changeViewZones(accessor => {
        if (this.peekZoneId) {
          accessor.removeZone(this.peekZoneId);
        }
      });
    }
    this.peekZoneId = null;
    this.peekChangeKey = null;
    this.peekDomNode = null;
  }

  private async loadIndexContent(): Promise<void> {
    if (this.disposed) return;
    if (this.projectId <= 0 || !this.workingDir) return;
    this.requestId++;
    this.changes = [];
    this.closePeek();
    this.decorationCollection.clear();
    this.indexContentLoading = true;
    try {
      const normalizedPath = this.filePath.replace(/\\/g, '/').replace(/^\/+/, '');
      const ref = `:${normalizedPath}`;
      const content = await this.gitTransport.show(this.projectId, this.workingDir, ref);
      if (content) {
        this.indexContent = content;
        this.isNewFile = false;
      } else {
        this.indexContent = null;
        this.isNewFile = true;
      }
    } catch {
      this.indexContent = null;
      this.isNewFile = true;
    } finally {
      this.indexContentLoading = false;
      if (!this.disposed) {
        this.scheduleCompute(true);
      }
    }
  }

  onContentChanged(): void {
    if (this.disposed || this.indexContentLoading) return;
    if (this.isLargeFile) return;
    this.scheduleCompute(false);
  }

  onFileSaved(): void {
    void this.loadIndexContent();
  }

  refreshBase(): void {
    void this.loadIndexContent();
  }

  private getDebounceDelay(): number {
    const editorModel = this.editor.getModel();
    if (!editorModel) return MIN_DEBOUNCE_DELAY;
    const lineCount = editorModel.getLineCount();
    this.isLargeFile = lineCount > LARGE_FILE_LINE_THRESHOLD;
    return Math.min(MIN_DEBOUNCE_DELAY + Math.floor(lineCount / 1000) * 50, MAX_DEBOUNCE_DELAY);
  }

  private scheduleCompute(immediate: boolean): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    if (immediate) {
      this.computeAndApply();
    } else {
      this.debounceTimer = setTimeout(() => {
        this.computeAndApply();
      }, this.getDebounceDelay());
    }
  }

  private computeAndApply(): void {
    if (this.disposed || this.indexContent === null || this.isNewFile) {
      this.decorationCollection.clear();
      return;
    }

    const editorModel = this.editor.getModel();
    if (!editorModel) return;
    if (editorModel.uri.toString() !== this.modelUri) return;

    const currentContent = editorModel.getValue();
    this.requestId++;
    this.worker.postMessage({
      id: this.requestId,
      original: this.indexContent,
      current: currentContent,
    });
  }

  private onWorkerMessage = (e: MessageEvent<{ id: number; changes: DirtyDiffChange[] }>): void => {
    if (this.disposed) return;
    if (e.data.id !== this.requestId) return;
    if (this.isNewFile) return;
    const model = this.editor.getModel();
    if (!model || model.uri.toString() !== this.modelUri) return;
    this.changes = e.data.changes;
    this.applyDecorations(this.changes);
  };

  private onWorkerError = (): void => {
    if (this.disposed) return;
    this.decorationCollection.clear();
  };

  private applyDecorations(changes: DirtyDiffChange[]): void {
    if (
      this.peekChangeKey &&
      !changes.some(change => this.getChangeKey(change) === this.peekChangeKey)
    ) {
      this.closePeek();
    }

    const decorations: monaco.editor.IModelDeltaDecoration[] = changes.map(change => {
      const color = OVERVIEW_COLORS[change.type];
      const darkColor = OVERVIEW_COLORS_DARK[change.type];
      const overviewRuler = {
        color,
        darkColor,
        position: monaco.editor.OverviewRulerLane.Left,
      };
      const minimap = {
        color,
        darkColor,
        position: monaco.editor.MinimapPosition.Gutter,
      };

      if (change.type === 'deleted') {
        return {
          range: new monaco.Range(change.startLine, 1, change.startLine, 1),
          options: {
            isWholeLine: true,
            linesDecorationsClassName: 'dirty-diff-gutter-deleted-container',
            linesDecorationsTooltip: 'Local Changes',
            overviewRuler,
            minimap,
            description: 'dirty-diff-deleted',
          },
        };
      }

      return {
        range: new monaco.Range(change.startLine, 1, change.endLine, 1),
        options: {
          isWholeLine: true,
          linesDecorationsClassName:
            change.type === 'added' ? 'dirty-diff-gutter-added' : 'dirty-diff-gutter-modified',
          linesDecorationsTooltip: 'Local Changes',
          overviewRuler,
          minimap,
          description: `dirty-diff-${change.type}`,
        },
      };
    });

    this.decorationCollection.set(decorations);
  }

  dispose(): void {
    this.disposed = true;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.worker) {
      this.worker.removeEventListener('message', this.onWorkerMessage);
      this.worker.removeEventListener('error', this.onWorkerError);
      this.worker.terminate();
    }
    this.decorationCollection?.clear();
    this.closePeek();
    this.mouseDownDisposable?.dispose();
    this.mouseDownDisposable = null;
    this.mouseUpDisposable?.dispose();
    this.mouseUpDisposable = null;
  }
}
