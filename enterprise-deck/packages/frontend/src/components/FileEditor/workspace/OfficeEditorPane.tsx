import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { PptxPreview } from '@verdent/app-shared-ui/presentation';
import { useService } from '@verdent/service-store-sdk';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Row } from 'read-excel-file';
import { ThemeStore } from '../../../models/theme';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import type { OfficeEditorInput } from '../../../services/editor/OfficeEditorInput';
import { isAbsolutePath, joinPathSegments } from '../../../utils/filePath';
import { FileBreadcrumb } from './FileBreadcrumb';

export interface OfficeEditorPaneProps {
  input: OfficeEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

// Lazily load `docx-preview` (and its `jszip` dependency) only when an Office
// document is actually opened. Keeps the first-paint chunk free of jszip so
// the web/CDN build doesn't drag in Node-only jszip modules through Rollup.
let docxPreviewModulePromise: Promise<typeof import('docx-preview')> | null = null;
const loadDocxPreview = (): Promise<typeof import('docx-preview')> => {
  if (!docxPreviewModulePromise) {
    docxPreviewModulePromise = import('docx-preview');
  }
  return docxPreviewModulePromise;
};

// Same treatment for `read-excel-file`, only needed for xlsx documents.
let readExcelModulePromise: Promise<typeof import('read-excel-file')> | null = null;
const loadReadExcel = (): Promise<typeof import('read-excel-file')> => {
  if (!readExcelModulePromise) {
    readExcelModulePromise = import('read-excel-file');
  }
  return readExcelModulePromise;
};

export const OfficeEditorPane: React.FC<OfficeEditorPaneProps> = observer(({ input }) => {
  useLingui();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const docxContainerRef = useRef<HTMLDivElement>(null);
  const [docxReady, setDocxReady] = useState(false);
  const [xlsxData, setXlsxData] = useState<Row[]>([]);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState<string | null>(null);
  const [fileBlob, setFileBlob] = useState<Blob | null>(null);
  const [pptxData, setPptxData] = useState<ArrayBuffer | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const previewCacheRevision = input.previewCacheRevision;

  const themeStore = useService(ThemeStore);
  const isDarkMode = themeStore.useStore(() => themeStore.isDarkMode());

  const isDocx = input.officeType === 'docx';
  const isPptx = input.officeType === 'pptx';

  useEffect(() => {
    let disposed = false;

    const loadFile = async () => {
      // Compute the absolute path to read from. There are two regimes:
      //  - Workspace-bound pane (worker/project): `input.filePath` is
      //    relative to the owning input's workspace.
      //  - Standalone pane (manager-standalone): no real project exists, the
      //    pane's workingDir is `/`, and `input.filePath` is a path relative
      //    to `/` (i.e. the original absolute path minus its leading slash).
      //    Resolve it against `input.workingDir`.
      const filePathIsAbsolute = isAbsolutePath(input.filePath);
      let fullPath: string | null = null;
      if (filePathIsAbsolute) {
        fullPath = input.filePath;
      } else if (input.workingDir) {
        fullPath = joinPathSegments(input.workingDir, input.filePath);
      }

      if (!fullPath) {
        setError(t`No active workspace`);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);
        setDocxReady(false);
        setFileBlob(null);
        setPptxData(null);
        setXlsxData([]);
        setSheetNames([]);
        setActiveSheet(null);

        const resource = await input.loadOfficeResource(fullPath);

        if (disposed || !resource) return;
        const buffer = resource.value;

        if (isDocx) {
          const arrayBuffer = new Uint8Array(buffer).buffer;
          const { renderAsync } = await loadDocxPreview();
          if (disposed || !docxContainerRef.current) return;
          docxContainerRef.current.innerHTML = '';
          await renderAsync(arrayBuffer, docxContainerRef.current, undefined, {
            className: 'docx-preview',
            inWrapper: true,
            ignoreWidth: false,
            ignoreHeight: true,
            ignoreFonts: false,
            breakPages: false,
            useBase64URL: true,
            renderHeaders: true,
            renderFooters: true,
            renderFootnotes: true,
            renderEndnotes: true,
          });
          if (disposed) return;
          setDocxReady(true);
        } else if (isPptx) {
          setPptxData(new Uint8Array(buffer).buffer);
        } else {
          const blob = new Blob([new Uint8Array(buffer)]);
          setFileBlob(blob);
          const { default: readXlsxFile, readSheetNames } = await loadReadExcel();
          if (disposed) return;
          const names = await readSheetNames(blob);
          if (disposed) return;
          setSheetNames(names);
          if (names.length > 0) {
            setActiveSheet(names[0]);
            const rows = await readXlsxFile(blob, { sheet: names[0] });
            if (disposed) return;
            setXlsxData(rows);
          }
        }

        if (!isPptx) {
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load office file:', err);
        if (!disposed) {
          const message = err instanceof Error ? err.message : t`Failed to load file`;
          setError(message);
          setLoading(false);
        }
      }
    };

    void loadFile();

    return () => {
      disposed = true;
    };
  }, [
    input,
    input.filePath,
    input.projectId,
    input.workingDir,
    isDocx,
    isPptx,
    previewCacheRevision,
    reloadKey,
  ]);

  const handleSheetChange = useCallback(
    async (sheetName: string) => {
      if (!fileBlob || sheetName === activeSheet) return;

      setLoading(true);
      try {
        const { default: readXlsxFile } = await loadReadExcel();
        const rows = await readXlsxFile(fileBlob, { sheet: sheetName });
        setXlsxData(rows);
        setActiveSheet(sheetName);
      } catch (err) {
        console.error('Failed to load sheet:', err);
        setError(err instanceof Error ? err.message : t`Failed to load sheet`);
      } finally {
        setLoading(false);
      }
    },
    [fileBlob, activeSheet],
  );

  const formatCell = (value: Row[number]): string => {
    if (value === null || value === undefined) return '';
    if (value instanceof Date) return value.toLocaleDateString();
    return String(value);
  };

  if (error) {
    return (
      <div className='flex flex-col items-center justify-center h-full text-danger'>
        <div className='text-sm font-medium mb-2'>
          {isPptx
            ? t`Failed to load presentation`
            : isDocx
              ? t`Failed to load document`
              : t`Failed to load spreadsheet`}
        </div>
        <div className='text-xs mb-4'>
          {isPptx
            ? t`This presentation may be damaged or its actual format may not match the file extension. Try opening it with a desktop presentation app.`
            : error}
        </div>
        <button
          type='button'
          className='px-3 py-1 text-xs rounded bg-default-900 text-default-0'
          onClick={() => {
            setReloadKey(previous => previous + 1);
          }}
        >
          <Trans>Retry</Trans>
        </button>
      </div>
    );
  }

  return (
    <div className='flex flex-col h-full'>
      <FileBreadcrumb filePath={input.filePath} />
      {loading && (
        <div className='flex flex-col items-center justify-center flex-1 text-default-400'>
          <div className='text-sm font-medium mb-2'>
            {isPptx ? (
              <Trans>Loading presentation…</Trans>
            ) : isDocx ? (
              <Trans>Loading document…</Trans>
            ) : (
              <Trans>Loading spreadsheet…</Trans>
            )}
          </div>
        </div>
      )}
      {isDocx && (
        <div
          ref={docxContainerRef}
          className={clsx(
            'flex-1 overflow-auto',
            isDarkMode ? 'bg-[#222225] docx-preview-dark' : 'bg-white',
            (loading || !docxReady) && 'hidden',
          )}
        />
      )}
      {isPptx && pptxData && (
        <PptxPreview
          data={pptxData}
          className={clsx(
            'flex-1 min-h-0 overflow-auto px-4 py-6',
            isDarkMode ? 'bg-[#222225]' : 'bg-black-clear-3-v2',
          )}
          onReady={() => setLoading(false)}
          onError={previewError => {
            console.error('Failed to render presentation:', previewError);
            setError(previewError.message);
            setLoading(false);
          }}
        />
      )}
      {!loading && !isDocx && !isPptx && (
        <div className='flex flex-col flex-1 overflow-hidden'>
          {sheetNames.length > 1 && (
            <div className='flex items-center gap-1 px-2 py-1 border-b border-black-clear-10-v2 bg-black-clear-3-v2 overflow-x-auto'>
              {sheetNames.map(name => (
                <button
                  key={name}
                  type='button'
                  className={clsx(
                    'px-3 py-1 text-xs rounded whitespace-nowrap transition-colors',
                    activeSheet === name
                      ? 'bg-primary-500 text-white'
                      : 'bg-transparent text-default-600 hover:bg-black-clear-6-v2',
                  )}
                  onClick={() => handleSheetChange(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {xlsxData.length > 0 && (
            <div className='flex-1 overflow-auto'>
              <table className='w-full border-collapse text-xs'>
                <tbody>
                  {xlsxData.map((row, rowIndex) => (
                    <tr
                      key={rowIndex}
                      className={rowIndex === 0 ? 'bg-black-clear-6-v2 font-medium' : ''}
                    >
                      {row.map((cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          className='border border-black-clear-10-v2 px-2 py-1 whitespace-nowrap'
                        >
                          {formatCell(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
