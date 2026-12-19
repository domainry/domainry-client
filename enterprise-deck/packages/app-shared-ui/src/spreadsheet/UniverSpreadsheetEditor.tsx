import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { IWorkbookData } from '@univerjs/core';
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import '@univerjs/preset-sheets-core/lib/index.css';
import { UniverSheetsFindReplacePreset } from '@univerjs/preset-sheets-find-replace';
import '@univerjs/preset-sheets-find-replace/lib/index.css';
import { UniverSheetsSortPreset } from '@univerjs/preset-sheets-sort';
import { createUniver } from '@univerjs/presets';
import { CalculationMode } from '@univerjs/sheets-formula';
import { SetCellEditVisibleOperation } from '@univerjs/sheets-ui';
import { defaultTheme } from '@univerjs/themes';
import { SearchIcon } from '@verdent/design/icons';
import { useEffect, useRef, type MutableRefObject } from 'react';
import { resolveUniverLocale } from './univerSpreadsheetLocales';

const UNSUPPORTED_COMMAND_PARTS = ['merge', 'filter', 'numfmt', 'number-format'];

const MENU_CONFIG = {
  'sheet.command.insert-sheet': { hidden: false },
  'sheet.command.delete-sheet': { hidden: false },
  'sheet.command.rename-sheet': { hidden: false },
  'sheet.command.set-range-number-format': { hidden: true },
  'sheet.command.show-sheet': { hidden: false },
};

const OPEN_REPLACE_DIALOG_OPERATION_ID = 'ui.operation.open-replace-dialog';
const FIND_REPLACE_ICON_ID = 'verdent.spreadsheet.find-replace.icon';
const RADIX_WRAPPER_ATTR = 'data-radix-popper-content-wrapper';

function FindReplaceIcon(): React.ReactElement {
  return <SearchIcon size={18} />;
}

function isUnsupportedCommand(commandId: string): boolean {
  return UNSUPPORTED_COMMAND_PARTS.some(part => commandId.toLowerCase().includes(part));
}

/**
 * Radix portals toolbar dropdowns directly into document.body as
 * [data-radix-popper-content-wrapper] siblings of the app root.
 * We watch body for these elements and adjust their transform/maxWidth
 * so they align inside the editor pane boundary without being clipped or overflowing.
 */
function constrainPopupPortal(container: HTMLDivElement): () => void {
  type WrapperState = { obs: MutationObserver; rafId: number | null };
  const managed = new Map<HTMLElement, WrapperState>();

  const isUniverWrapper = (wrapper: HTMLElement) =>
    wrapper.querySelector('[class*="univer-"]') !== null;

  const adjustPosition = (wrapper: HTMLElement) => {
    const editor = container.getBoundingClientRect();
    if (!editor.width || !editor.height) return;

    const w = wrapper.getBoundingClientRect();
    if (w.width === 0 && w.height === 0) return;

    // Radix places wrapper using transform: translate(x, y)
    const transformMatch = wrapper.style.transform.match(/translate(?:3d)?\(([-0-9.]+)px,\s*([-0-9.]+)px/);
    if (!transformMatch) return;

    const currentX = Number.parseFloat(transformMatch[1]);
    const currentY = Number.parseFloat(transformMatch[2]);

    // Ensure wrapper left edge >= editor.left
    let newX = Math.max(currentX, editor.left);

    // If wrapper right edge overflows editor.right, shift left if room allows
    if (newX + w.width > editor.right) {
      newX = Math.max(editor.left, editor.right - w.width);
    }

    // Maximum width allowed from newX to editor.right
    const availWidth = Math.max(100, Math.min(editor.width, editor.right - newX));
    const availWidthPx = `${availWidth}px`;
    const maxHeightPx = `${editor.height}px`;

    // Set Radix/Univer CSS variables and max-width so grid content wraps cleanly
    wrapper.style.setProperty('--radix-popper-available-width', availWidthPx);
    wrapper.style.setProperty('--radix-popover-content-available-width', availWidthPx);
    if (wrapper.style.maxWidth !== availWidthPx) {
      wrapper.style.maxWidth = availWidthPx;
    }

    const popoverContent = wrapper.querySelector<HTMLElement>('[data-slot="popover-content"]');
    if (popoverContent) {
      popoverContent.style.setProperty('--radix-popper-available-width', availWidthPx);
      popoverContent.style.setProperty('--radix-popover-content-available-width', availWidthPx);
      if (popoverContent.style.maxWidth !== availWidthPx) popoverContent.style.maxWidth = availWidthPx;
      if (popoverContent.style.maxHeight !== maxHeightPx) popoverContent.style.maxHeight = maxHeightPx;
      if (popoverContent.style.overflow !== 'auto') popoverContent.style.overflow = 'auto';
    }

    if (Math.abs(newX - currentX) > 0.5) {
      wrapper.style.transform = `translate(${newX}px, ${currentY}px)`;
    }
  };

  const schedule = (wrapper: HTMLElement) => {
    const state = managed.get(wrapper);
    if (!state) return;
    if (state.rafId !== null) cancelAnimationFrame(state.rafId);
    state.rafId = requestAnimationFrame(() => {
      state.rafId = null;
      adjustPosition(wrapper);
    });
  };

  const add = (wrapper: HTMLElement) => {
    if (managed.has(wrapper)) return;
    requestAnimationFrame(() => {
      if (managed.has(wrapper) || !isUniverWrapper(wrapper)) return;
      const state: WrapperState = { obs: null!, rafId: null };
      state.obs = new MutationObserver(() => schedule(wrapper));
      state.obs.observe(wrapper, { attributes: true, attributeFilter: ['style'] });
      managed.set(wrapper, state);
      schedule(wrapper);
    });
  };

  const remove = (wrapper: HTMLElement) => {
    const state = managed.get(wrapper);
    if (!state) return;
    state.obs.disconnect();
    if (state.rafId !== null) cancelAnimationFrame(state.rafId);
    managed.delete(wrapper);
  };

  const bodyObs = new MutationObserver(mutations => {
    for (const { addedNodes, removedNodes } of mutations) {
      for (const node of Array.from(addedNodes)) {
        if (node instanceof HTMLElement && node.hasAttribute(RADIX_WRAPPER_ATTR)) add(node);
      }
      for (const node of Array.from(removedNodes)) {
        if (node instanceof HTMLElement) remove(node);
      }
    }
  });
  bodyObs.observe(document.body, { childList: true });

  const onResize = () => {
    for (const wrapper of managed.keys()) schedule(wrapper);
  };
  const resizeObs = new ResizeObserver(onResize);
  resizeObs.observe(container);
  window.addEventListener('resize', onResize);

  return () => {
    bodyObs.disconnect();
    resizeObs.disconnect();
    window.removeEventListener('resize', onResize);
    for (const [wrapper, state] of managed) {
      state.obs.disconnect();
      if (state.rafId !== null) cancelAnimationFrame(state.rafId);
      wrapper.style.removeProperty('max-width');
    }
    managed.clear();
  };
}

export interface UniverSpreadsheetEditorController {
  flush(): Promise<IWorkbookData | null>;
  locate(sheetName: string, rowRange: readonly number[]): boolean;
}

export interface UniverSpreadsheetEditorProps {
  snapshot: IWorkbookData;
  readonly?: boolean;
  instanceKey?: string | number;
  onRequestSave?(): void;
  onInitialized?(snapshot: IWorkbookData): void;
  onSnapshotChange(snapshot: IWorkbookData): void;
  onPendingEditChange(pending: boolean): void;
  onReady(controller: UniverSpreadsheetEditorController): void;
  onDispose(): void;
}

type SpreadsheetCallbacks = Pick<
  UniverSpreadsheetEditorProps,
  | 'onRequestSave'
  | 'onInitialized'
  | 'onSnapshotChange'
  | 'onPendingEditChange'
  | 'onReady'
  | 'onDispose'
>;

function initializeSpreadsheet(
  container: HTMLDivElement,
  snapshot: IWorkbookData,
  localeConfig: ReturnType<typeof resolveUniverLocale>,
  readonly: boolean,
  callbacksRef: MutableRefObject<SpreadsheetCallbacks>,
  isCurrentInstance: () => boolean,
  onFinalSnapshot: (snapshot: IWorkbookData) => void,
): () => void {
  let disposed = false;
  const { univer, univerAPI } = createUniver({
    locale: localeConfig.locale,
    locales: { [localeConfig.locale]: localeConfig.messages },
    theme: defaultTheme,
    presets: [
      UniverSheetsCorePreset({
        container,
        disableAutoFocus: readonly ? true : undefined,
        contextMenu: !readonly,
        header: !readonly,
        toolbar: !readonly,
        ribbonType: 'simple',
        formulaBar: true,
        footer: {
          sheetBar: true,
          statisticBar: false,
          menus: true,
          zoomSlider: false,
          addSheetButtonConfig: { show: !readonly },
        },
        formula: { initialFormulaComputing: CalculationMode.FORCED },
        menu: MENU_CONFIG,
      }),
      UniverSheetsFindReplacePreset(),
      UniverSheetsSortPreset(),
    ],
  });
  const releasePopupBoundary = constrainPopupPortal(container);
  const workbook = univerAPI.createWorkbook(snapshot);
  if (readonly) workbook.setEditable(false);
  if (callbacksRef.current.onRequestSave) {
    const saveLabel = t`Save`;
    univerAPI
      .createMenu({
        id: 'verdent.spreadsheet.save',
        title: saveLabel,
        tooltip: saveLabel,
        action: () => callbacksRef.current.onRequestSave?.(),
        order: -1000,
      })
      .appendTo('ribbon.start.history');
  }
  univerAPI.registerComponent(FIND_REPLACE_ICON_ID, FindReplaceIcon);
  const findReplaceLabel = t`Find and Replace`;
  univerAPI
    .createMenu({
      id: 'verdent.spreadsheet.find-replace',
      icon: FIND_REPLACE_ICON_ID,
      title: '',
      tooltip: findReplaceLabel,
      action: () => void univerAPI.executeCommand(OPEN_REPLACE_DIALOG_OPERATION_ID),
      order: 1000,
    })
    .appendTo('ribbon.start.history');

  let initialized = false;
  let userEditStarted = false;
  const saveSnapshot = () => {
    const nextSnapshot = workbook.save();
    callbacksRef.current.onSnapshotChange(nextSnapshot);
    return nextSnapshot;
  };
  const acceptInitializedSnapshot = () => {
    if (disposed || initialized) return;
    initialized = true;
    const initializedSnapshot = workbook.save();
    if (!userEditStarted) callbacksRef.current.onInitialized?.(initializedSnapshot);
    callbacksRef.current.onSnapshotChange(initializedSnapshot);
  };
  void univerAPI.getFormula().onCalculationResultApplied().then(acceptInitializedSnapshot);
  const commandDisposable = univerAPI.onCommandExecuted(command => {
    if (command.id === SetCellEditVisibleOperation.id) {
      const visible = Boolean((command.params as { visible?: boolean } | undefined)?.visible);
      if (visible) userEditStarted = true;
      callbacksRef.current.onPendingEditChange(visible);
      if (!visible && initialized) saveSnapshot();
      return;
    }
    if (
      initialized &&
      command.id !== 'sheet.operation.set-active-cell-edit' &&
      !isUnsupportedCommand(command.id)
    ) {
      saveSnapshot();
    }
  });
  const beforeCommandDisposable = univerAPI.addEvent(
    univerAPI.Event.BeforeCommandExecute,
    event => {
      if (isUnsupportedCommand(event.id)) event.cancel = true;
    },
  );
  callbacksRef.current.onReady({
    locate(sheetName, rowRange) {
      if (disposed) return false;
      const sheet = workbook.getSheetByName(sheetName);
      const [start, end] = rowRange;
      if (!sheet || rowRange.length !== 2 || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start! < 1 || end! < start! || end! > sheet.getMaxRows()) return false;
      workbook.setActiveSheet(sheet);
      sheet.setActiveRange(sheet.getRange(start! - 1, 0, end! - start! + 1, sheet.getMaxColumns()));
      sheet.scrollToCell(start! - 1, 0);
      return workbook.getActiveSheet().getSheetId() === sheet.getSheetId();
    },
    async flush() {
      if (disposed) return null;
      if (workbook.isCellEditing()) {
        await univerAPI.executeCommand(SetCellEditVisibleOperation.id, {
          unitId: workbook.getId(),
          visible: false,
        });
      }
      return saveSnapshot();
    },
  });

  return () => {
    if (isCurrentInstance()) {
      const finalSnapshot = saveSnapshot();
      if (!initialized && !userEditStarted) callbacksRef.current.onInitialized?.(finalSnapshot);
      onFinalSnapshot(finalSnapshot);
    }
    disposed = true;
    releasePopupBoundary();
    commandDisposable.dispose();
    beforeCommandDisposable.dispose();
    callbacksRef.current.onDispose();
    univer.dispose();
  };
}

export function UniverSpreadsheetEditor({
  snapshot,
  readonly = false,
  instanceKey,
  onRequestSave,
  onInitialized,
  onSnapshotChange,
  onPendingEditChange,
  onReady,
  onDispose,
}: UniverSpreadsheetEditorProps): React.ReactElement {
  const { i18n } = useLingui();
  const localeConfig = resolveUniverLocale(i18n.locale);
  const containerRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({
    onRequestSave,
    onInitialized,
    onSnapshotChange,
    onPendingEditChange,
    onReady,
    onDispose,
  });
  callbacksRef.current = {
    onRequestSave,
    onInitialized,
    onSnapshotChange,
    onPendingEditChange,
    onReady,
    onDispose,
  };
  const initialSnapshotRef = useRef(snapshot);
  const previousInstanceKeyRef = useRef(instanceKey);
  if (previousInstanceKeyRef.current !== instanceKey) {
    previousInstanceKeyRef.current = instanceKey;
    initialSnapshotRef.current = snapshot;
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    return initializeSpreadsheet(
      container,
      initialSnapshotRef.current,
      localeConfig,
      readonly,
      callbacksRef,
      () => previousInstanceKeyRef.current === instanceKey,
      finalSnapshot => {
        initialSnapshotRef.current = finalSnapshot;
      },
    );
  }, [instanceKey, localeConfig, readonly]);

  return <div ref={containerRef} className='h-full min-h-0 w-full overflow-hidden' />;
}
