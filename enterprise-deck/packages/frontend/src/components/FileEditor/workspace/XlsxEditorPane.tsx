import { Trans } from '@lingui/react/macro';
import { useLingui } from '@lingui/react';
import type { IWorkbookData } from '@univerjs/core';
import {
  UniverSpreadsheetEditor,
  type UniverSpreadsheetEditorController,
} from '@verdent/app-shared-ui/spreadsheet';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { OfficeEditorInput } from '../../../services/editor/OfficeEditorInput';
import { saveXlsxSpreadsheet } from '../../../services/editor/spreadsheetSaveCoordinator';
import { SaveConflictResolution } from '../../../services/editor/TextEditorModel';
import type { XlsxEditorInput } from '../../../services/editor/XlsxEditorInput';
import { translateXlsxLossyReason } from '../../../services/editor/xlsxLocalization';
import { OfficeEditorPane } from './OfficeEditorPane';
import { SaveConflictModal } from './SaveConflictModal';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';

interface XlsxEditorPaneProps {
  input: XlsxEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

export const XlsxEditorPane = observer(
  ({ input, tabState, editorGroup }: XlsxEditorPaneProps) => {
    useLingui();
    const { editorGroupService, editorGroupStore, editorService } = useWorkspaceEditor();
    const [model, setModel] = useState(input.model);
    const [loadError, setLoadError] = useState<string | null>(null);
    const controllerRef = useRef<UniverSpreadsheetEditorController | null>(null);
    const pendingSaveRef = useRef<Promise<void> | null>(null);
    const saveConflict = editorGroupStore.useStore(
      state => state.saveConflicts.get(input.id) ?? null,
    );
    const readonlyInput = useMemo(
      () =>
        new OfficeEditorInput({
          filePath: input.filePath,
          workingDir: input.workingDir,
          projectId: input.projectId,
          officeType: 'xlsx',
          transport: { file: input.fileTransport },
        }),
      [input],
    );

    useEffect(() => {
      let disposed = false;
      void input
        .resolve()
        .then(resolved => {
          if (!disposed) setModel(resolved);
        })
        .catch(error => {
          if (!disposed) setLoadError(error instanceof Error ? error.message : String(error));
        });
      return () => {
        disposed = true;
        input.releaseResources();
      };
    }, [input]);

    useEffect(() => () => readonlyInput.dispose(), [readonlyInput]);

    const handleSave = useCallback(async () => {
      if (pendingSaveRef.current) return pendingSaveRef.current;
      if (!model) return;
      const snapshot = await controllerRef.current?.flush();
      if (snapshot) model.updateSnapshot(snapshot);
      const pendingSave = saveXlsxSpreadsheet({
        editorGroup,
        editorGroupService,
        editorService,
      }, input, model);
      pendingSaveRef.current = pendingSave;
      try {
        await pendingSave;
      } finally {
        if (pendingSaveRef.current === pendingSave) pendingSaveRef.current = null;
      }
    }, [editorGroup, editorGroupService, editorService, input, model]);

    const handleSnapshotChange = useCallback(
      (snapshot: IWorkbookData) => model?.updateSnapshot(snapshot),
      [model],
    );

    const handleInitialized = useCallback(
      (snapshot: IWorkbookData) => model?.acceptInitializedSnapshot(snapshot),
      [model],
    );

    const handlePendingEditChange = useCallback(
      (pending: boolean) => {
        if (pending) model?.markPendingEdit();
        else model?.clearPendingEdit();
      },
      [model],
    );

    useEffect(() => {
      if (!model || loadError) return;
      editorGroupService.registerSaveHandler(input, handleSave);
      return () => editorGroupService.unregisterSaveHandler(input);
    }, [editorGroupService, handleSave, input, loadError, model]);

    if (loadError) {
      return (
        <OfficeEditorPane input={readonlyInput} tabState={tabState} editorGroup={editorGroup} />
      );
    }

    if (!model?.snapshot) {
      return (
        <div className='flex h-full items-center justify-center text-sm text-black-clear-45-v2'>
          <Trans>Loading spreadsheet…</Trans>
        </div>
      );
    }

    return (
      <div className='flex h-full min-h-0 flex-col'>
        {model.requiresSaveAsCopy && (
          <div className='border-b border-status-warning-warning-v2 bg-status-warning-warning-v2/10 px-3 py-2 text-xs text-black-clear-65-v2'>
            <Trans>
              This workbook contains features that cannot be preserved. You can edit it, but saving
              will create a copy and may remove:
            </Trans>{' '}
            {model.lossyReasons.map(translateXlsxLossyReason).join(', ')}
          </div>
        )}
        <div className='min-h-0 flex-1'>
          <UniverSpreadsheetEditor
            snapshot={model.snapshot}
            instanceKey={model.snapshot.id}
            onRequestSave={() => void handleSave()}
            onSnapshotChange={handleSnapshotChange}
            onInitialized={handleInitialized}
            onPendingEditChange={handlePendingEditChange}
            onReady={controller => {
              controllerRef.current = controller;
            }}
            onDispose={() => {
              controllerRef.current = null;
            }}
          />
        </div>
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
      </div>
    );
  },
);