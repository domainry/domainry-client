import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { CellValueType, LocaleType, type IWorkbookData } from '@univerjs/core';
import {
  UniverSpreadsheetEditor,
  type UniverSpreadsheetEditorController,
} from '@verdent/app-shared-ui/spreadsheet';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VariableSizeGrid as Grid } from 'react-window';
import type { CsvEditorInput } from '../../../services/editor/CsvEditorInput';
import type { CsvEditorModel } from '../../../services/editor/CsvEditorModel';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { saveCsvSpreadsheet } from '../../../services/editor/spreadsheetSaveCoordinator';
import { SaveConflictResolution } from '../../../services/editor/TextEditorModel';
import { SaveConflictModal } from './SaveConflictModal';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';

interface CsvEditorPaneProps {
  input: CsvEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

const ROW_HEIGHT = 32;
const COLUMN_WIDTH = 160;
const ROW_NUMBER_WIDTH = 56;

export const CsvEditorPane = observer(({ input, editorGroup }: CsvEditorPaneProps) => {
  useLingui();
  const { editorGroupStore, editorGroupService, editorService } = useWorkspaceEditor();
  const [model, setModel] = useState<CsvEditorModel | null>(input.model);
  const [error, setError] = useState<string | null>(null);
  const editorControllerRef = useRef<UniverSpreadsheetEditorController | null>(null);
  const pendingSaveRef = useRef<Promise<void> | null>(null);
  const saveConflict = editorGroupStore.useStore(state => state.saveConflicts.get(input.id) ?? null);

  const handleSave = useCallback(async () => {
    if (pendingSaveRef.current) {
      await pendingSaveRef.current;
      return;
    }
    if (!model) return;
    const snapshot = await editorControllerRef.current?.flush();
    if (snapshot) model.updateWorkbook(snapshot);
    const pendingSave = saveCsvSpreadsheet({
      editorGroup,
      editorGroupService,
      editorService,
    }, input, model);
    pendingSaveRef.current = pendingSave;
    try {
      await pendingSave;
    } finally {
      if (pendingSaveRef.current === pendingSave) {
        pendingSaveRef.current = null;
      }
    }
  }, [editorGroup, editorGroupService, editorService, input, model]);

  const handleEditorReady = useCallback((controller: UniverSpreadsheetEditorController) => {
    editorControllerRef.current = controller;
  }, []);

  const handleEditorDispose = useCallback(() => {
    editorControllerRef.current = null;
  }, []);

  useEffect(() => {
    editorGroupService.registerSaveHandler(input, handleSave);
    return () => editorGroupService.unregisterSaveHandler(input);
  }, [editorGroupService, handleSave, input]);

  useEffect(() => {
    let disposed = false;
    void input
      .resolve()
      .then(resolvedModel => {
        if (!disposed) setModel(resolvedModel);
      })
      .catch(reason => {
        if (!disposed) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      disposed = true;
    };
  }, [input]);

  if (error) {
    return <div className='flex h-full items-center justify-center text-sm text-red-500'>{error}</div>;
  }

  if (!model) {
    return (
      <div className='flex h-full items-center justify-center'>
        <div className='h-5 w-5 animate-spin rounded-full border-2 border-black-clear-15-v2 border-t-black-clear-60-v2' />
      </div>
    );
  }

  const editor = model.document.readonly ? (
    <CsvReadonlyViewer model={model} />
  ) : (
    <CsvSpreadsheetEditor
      model={model}
      onRequestSave={handleSave}
      onReady={handleEditorReady}
      onDispose={handleEditorDispose}
    />
  );

  return (
    <>
      {editor}
      <SaveConflictModal
        isOpen={Boolean(saveConflict)}
        fileName={input.getName()}
        onResolve={resolution =>
          editorGroupService.resolveSaveConflict(
            input,
            resolution as SaveConflictResolution,
            'default',
          )
        }
        onClose={() => editorGroupStore.getState().setSaveConflict(input.id, null)}
      />
    </>
  );
});

const CsvSpreadsheetEditor = observer(
  ({
    model,
    onRequestSave,
    onReady,
    onDispose,
  }: {
    model: CsvEditorModel;
    onRequestSave: () => Promise<void>;
    onReady: (handle: UniverSpreadsheetEditorController) => void;
    onDispose: () => void;
  }) => {
    const reloadRevision = model.reloadRevision;
    const initialSnapshotRef = useRef<IWorkbookData | null>(null);
    const handleSnapshotChange = useCallback(
      (snapshot: IWorkbookData) => {
        model.updateWorkbook(snapshot);
      },
      [model],
    );
    const handleInitialized = useCallback(
      (snapshot: IWorkbookData) => {
        model.acceptNormalizedWorkbookBaseline(snapshot);
      },
      [model],
    );
    const handlePendingEditChange = useCallback(
      (pending: boolean) => {
        if (pending) model.markPendingEdit();
        else model.clearPendingEdit();
      },
      [model],
    );
    if (!initialSnapshotRef.current || model.workbookSnapshot === null) {
      initialSnapshotRef.current = createWorkbookData(model, LocaleType.ZH_CN);
      model.initializeWorkbook(initialSnapshotRef.current);
    }

    return (
      <div className='flex h-full min-h-0 flex-col'>
        <div className='min-h-0 flex-1 bg-white'>
          <UniverSpreadsheetEditor
            snapshot={initialSnapshotRef.current}
            instanceKey={reloadRevision}
            onRequestSave={() => void onRequestSave()}
            onInitialized={handleInitialized}
            onSnapshotChange={handleSnapshotChange}
            onPendingEditChange={handlePendingEditChange}
            onReady={onReady}
            onDispose={onDispose}
          />
        </div>
      </div>
    );
  },
);

const CsvReadonlyViewer = observer(({ model }: { model: CsvEditorModel }) => {
  const { rows, columnCount, byteLength, rowCount } = model.document;
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 480, height: 240 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({
        width: Math.max(entry.contentRect.width, 1),
        height: Math.max(entry.contentRect.height - ROW_HEIGHT, 1),
      });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='border-b border-black-clear-6-v2 bg-yellow-50 px-3 py-2 text-xs text-yellow-800'>
        <Trans>This CSV is larger than 10 MB or 100,000 rows and is read-only.</Trans>{' '}
        {(byteLength / 1024 / 1024).toFixed(1)} MB · {rowCount.toLocaleString()} rows
      </div>
      <div ref={containerRef} className='min-h-0 flex-1 overflow-hidden'>
        <Grid
          columnCount={Math.max(columnCount, 1) + 1}
          columnWidth={(index: number) => (index === 0 ? ROW_NUMBER_WIDTH : COLUMN_WIDTH)}
          height={size.height}
          rowCount={rows.length}
          rowHeight={() => ROW_HEIGHT}
          width={size.width}
          itemData={{ rows, hasHeader: model.document.hasHeader }}
        >
          {ReadonlyCell}
        </Grid>
      </div>
    </div>
  );
});

function ReadonlyCell({
  columnIndex,
  rowIndex,
  data,
  style,
}: {
  columnIndex: number;
  rowIndex: number;
  data: { rows: string[][]; hasHeader: boolean };
  style: React.CSSProperties;
}) {
  const value =
    columnIndex === 0 ? String(rowIndex + 1) : (data.rows[rowIndex]?.[columnIndex - 1] ?? '');
  const isHeader = data.hasHeader && rowIndex === 0;
  return (
    <div
      style={style}
      className={`truncate border-b border-r border-black-clear-6-v2 px-2 py-1 text-sm ${
        columnIndex === 0 || isHeader
          ? 'bg-grey-50 font-medium text-black-clear-65-v2'
          : 'text-black-clear-85-v2'
      }`}
      title={value}
    >
      {value}
    </div>
  );
}

function createWorkbookData(model: CsvEditorModel, locale: LocaleType): IWorkbookData {
  const cellData: NonNullable<IWorkbookData['sheets']>[string]['cellData'] = {};
  model.document.rows.forEach((row, rowIndex) => {
    cellData[rowIndex] = {};
    row.forEach((value, columnIndex) => {
      cellData[rowIndex]![columnIndex] = { v: value, t: CellValueType.STRING };
    });
  });

  return {
    id: model.resource,
    name: model.filePath,
    appVersion: '1.0.0',
    locale,
    sheetOrder: ['csv-sheet'],
    styles: {},
    sheets: {
      'csv-sheet': {
        id: 'csv-sheet',
        name: model.filePath,
        rowCount: Math.max(model.document.rowCount, 1),
        columnCount: Math.max(model.document.columnCount, 26),
        cellData,
      },
    },
  };
}
