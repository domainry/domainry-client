/**
 * ConflictDecorationController - Manage Monaco decorations for conflict regions
 *
 * Responsibilities:
 * - Highlight conflict regions with background colors
 * - Insert action buttons via ViewZones
 * - Cleanup decorations and view zones on dispose
 */

import * as monaco from 'monaco-editor';

import type { ConflictAction, ConflictRegion } from './types';

/** CSS class names for conflict decorations */
const CSS_CLASSES = {
  markerLine: 'conflict-marker-line',
  currentRegion: 'conflict-current-region',
  currentHeader: 'conflict-current-header',
  incomingRegion: 'conflict-incoming-region',
  incomingHeader: 'conflict-incoming-header',
  separatorLine: 'conflict-separator-line',
  actionBar: 'conflict-action-bar',
  currentChangeLabel: 'conflict-current-change-label',
  incomingChangeLabel: 'conflict-incoming-change-label',
};

export class ConflictDecorationController {
  private editor: monaco.editor.IStandaloneCodeEditor;
  private decorations: monaco.editor.IEditorDecorationsCollection | null = null;
  private highlightDecorations: monaco.editor.IEditorDecorationsCollection | null = null;
  private viewZoneIds: string[] = [];
  private viewZoneDomNodes: Map<string, HTMLElement> = new Map();

  constructor(editor: monaco.editor.IStandaloneCodeEditor) {
    this.editor = editor;
  }

  /**
   * Update decorations for all conflict regions
   */
  updateDecorations(conflicts: ConflictRegion[]): void {
    const decorationOptions: monaco.editor.IModelDeltaDecoration[] = [];
    const model = this.editor.getModel();

    for (const conflict of conflicts) {
      if (conflict.resolved) continue;

      const startLineLength = model?.getLineLength(conflict.fullRange.startLine) ?? 1;
      const endLineLength = model?.getLineLength(conflict.fullRange.endLine) ?? 1;

      // <<<<<<< 行 - 开始标记 + (Current Change) 标签（深绿色背景）
      decorationOptions.push({
        range: new monaco.Range(
          conflict.fullRange.startLine,
          1,
          conflict.fullRange.startLine,
          startLineLength + 1,
        ),
        options: {
          isWholeLine: true,
          className: CSS_CLASSES.currentHeader,
          glyphMarginClassName: 'conflict-glyph-start',
          after: {
            content: ' (Current Change)',
            inlineClassName: CSS_CLASSES.currentChangeLabel,
          },
          overviewRuler: {
            color: { id: 'merge.currentHeaderBackground' },
            position: monaco.editor.OverviewRulerLane.Left,
          },
        },
      });

      // Current 区域 - 绿色背景
      if (conflict.currentRange.startLine <= conflict.currentRange.endLine) {
        decorationOptions.push({
          range: new monaco.Range(
            conflict.currentRange.startLine,
            1,
            conflict.currentRange.endLine,
            1,
          ),
          options: {
            isWholeLine: true,
            className: CSS_CLASSES.currentRegion,
            overviewRuler: {
              color: { id: 'merge.currentContentBackground' },
              position: monaco.editor.OverviewRulerLane.Left,
            },
          },
        });
      }

      // ======= 行 - 分隔符
      decorationOptions.push({
        range: new monaco.Range(conflict.separatorLine, 1, conflict.separatorLine, 1),
        options: {
          isWholeLine: true,
          className: CSS_CLASSES.separatorLine,
        },
      });

      // Incoming 区域 - 蓝色背景
      if (conflict.incomingRange.startLine <= conflict.incomingRange.endLine) {
        decorationOptions.push({
          range: new monaco.Range(
            conflict.incomingRange.startLine,
            1,
            conflict.incomingRange.endLine,
            1,
          ),
          options: {
            isWholeLine: true,
            className: CSS_CLASSES.incomingRegion,
            overviewRuler: {
              color: { id: 'merge.incomingContentBackground' },
              position: monaco.editor.OverviewRulerLane.Left,
            },
          },
        });
      }

      // >>>>>>> 行 - 结束标记 + (Incoming Change) 标签（深蓝色背景）
      decorationOptions.push({
        range: new monaco.Range(
          conflict.fullRange.endLine,
          1,
          conflict.fullRange.endLine,
          endLineLength + 1,
        ),
        options: {
          isWholeLine: true,
          className: CSS_CLASSES.incomingHeader,
          after: {
            content: ' (Incoming Change)',
            inlineClassName: CSS_CLASSES.incomingChangeLabel,
          },
          overviewRuler: {
            color: { id: 'merge.incomingHeaderBackground' },
            position: monaco.editor.OverviewRulerLane.Left,
          },
        },
      });
    }

    // 更新装饰（自动清除旧装饰）
    if (this.decorations) {
      this.decorations.clear();
    }
    this.decorations = this.editor.createDecorationsCollection(decorationOptions);
  }

  /**
   * Update ViewZones to show action buttons above each conflict
   */
  updateViewZones(
    conflicts: ConflictRegion[],
    onAction: (id: string, action: ConflictAction) => void,
    onCompare?: (conflict: ConflictRegion) => void,
    currentConflictId?: string | null,
  ): void {
    const unresolvedConflicts = conflicts.filter(c => !c.resolved);

    if (unresolvedConflicts.length === 0 && this.viewZoneIds.length === 0) {
      return;
    }

    this.editor.changeViewZones(accessor => {
      for (const zoneId of this.viewZoneIds) {
        accessor.removeZone(zoneId);
      }
      this.viewZoneIds = [];
      this.viewZoneDomNodes.clear();

      for (let i = 0; i < conflicts.length; i++) {
        const conflict = conflicts[i];
        if (conflict.resolved) continue;

        const isActive = conflict.id === currentConflictId;
        const domNode = this.createActionButtons(
          conflict,
          action => {
            onAction(conflict.id, action);
          },
          () => {
            onCompare?.(conflict);
          },
          isActive,
        );

        this.viewZoneDomNodes.set(conflict.id, domNode);

        const zoneId = accessor.addZone({
          afterLineNumber: conflict.fullRange.startLine - 1,
          heightInPx: 24,
          domNode,
          suppressMouseDown: false,
        });

        this.viewZoneIds.push(zoneId);
      }
    });
  }

  /**
   * Highlight a conflict with a flash animation
   */
  highlightConflict(conflictId: string): void {
    const domNode = this.viewZoneDomNodes.get(conflictId);
    if (domNode) {
      domNode.classList.remove('conflict-action-bar-flash');
      void domNode.offsetWidth;
      domNode.classList.add('conflict-action-bar-flash');
    }
  }

  /**
   * Create DOM element for action buttons
   */
  private createActionButtons(
    conflict: ConflictRegion,
    onAction: (action: ConflictAction) => void,
    onCompare: () => void,
    isActive = false,
  ): HTMLElement {
    const container = document.createElement('div');
    container.className = CSS_CLASSES.actionBar;
    if (isActive) {
      container.classList.add('conflict-action-bar-active');
    }

    const actions: Array<{ text: string; handler: () => void }> = [
      { text: 'Accept Current Change', handler: () => onAction('accept-current') },
      { text: 'Accept Incoming Change', handler: () => onAction('accept-incoming') },
      { text: 'Accept Both Changes', handler: () => onAction('accept-both') },
      { text: 'Compare', handler: onCompare },
    ];

    actions.forEach((action, index) => {
      if (index > 0) {
        const separator = document.createElement('span');
        separator.className = 'conflict-action-separator';
        separator.textContent = '|';
        container.appendChild(separator);
      }

      const link = document.createElement('button');
      link.className = 'conflict-action-link';
      link.textContent = action.text;
      link.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        action.handler();
      };
      container.appendChild(link);
    });

    return container;
  }

  /**
   * Cleanup all decorations and view zones
   */
  dispose(): void {
    if (this.decorations) {
      this.decorations.clear();
      this.decorations = null;
    }

    this.editor.changeViewZones(accessor => {
      for (const zoneId of this.viewZoneIds) {
        accessor.removeZone(zoneId);
      }
      this.viewZoneIds = [];
    });
  }
}
