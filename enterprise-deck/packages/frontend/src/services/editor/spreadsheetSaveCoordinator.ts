import type { IWorkbookData } from '@univerjs/core';
import type { EditorGroup } from './EditorGroup';
import type { EditorGroupService } from './EditorGroupService';
import type { EditorService } from './EditorService';
import { resolveAvailableXlsxPath } from './spreadsheetSavePath';
import type { CsvEditorInput } from './CsvEditorInput';
import type { CsvEditorModel } from './CsvEditorModel';
import type { XlsxEditorInput } from './XlsxEditorInput';
import type { XlsxEditorModel } from './XlsxEditorModel';
import { bytesToBase64, encodeXlsx } from './xlsxCodec';
import { ipcService } from '../IPCService';

interface SpreadsheetSaveContext {
  editorGroup: EditorGroup;
  editorGroupService: EditorGroupService;
  editorService: EditorService;
}

async function openSavedWorkbook(
  context: SpreadsheetSaveContext,
  sourceInput: CsvEditorInput | XlsxEditorInput,
  targetPath: string,
  snapshot: IWorkbookData,
): Promise<void> {
  const groupId = context.editorService.getGroupId(context.editorGroup) ?? 'default';
  const nextInput = await context.editorService.openGeneratedXlsx(
    targetPath,
    snapshot,
    groupId,
    { forceNewTab: true },
  );
  const nextModel = await nextInput.resolve();
  await nextModel.markSaved();
  const sourceIndex = context.editorGroup.tabs.findIndex(tab => tab.input === sourceInput);
  const nextIndex = context.editorGroup.tabs.findIndex(tab => tab.input === nextInput);
  if (sourceIndex >= 0) context.editorGroup.closeEditor(sourceIndex, true);
  const adjustedNextIndex = sourceIndex >= 0 && nextIndex > sourceIndex ? nextIndex - 1 : nextIndex;
  if (adjustedNextIndex >= 0) context.editorGroup.setActiveEditor(adjustedNextIndex);
}

async function saveCsvAsXlsx(
  context: SpreadsheetSaveContext,
  input: CsvEditorInput,
  model: CsvEditorModel,
): Promise<void> {
  const snapshot = model.workbookSnapshot;
  if (!snapshot) return;
  const targetPath = await resolveAvailableXlsxPath({
    sourcePath: input.resource,
    projectId: input.projectId,
    file: input.transport.file,
    includeOriginalName: true,
  });
  const bytes = await encodeXlsx(snapshot);
  await input.transport.file.saveBase64ToFile(targetPath, bytesToBase64(bytes));
  await openSavedWorkbook(context, input, targetPath, snapshot);
}

export async function saveCsvSpreadsheet(
  context: SpreadsheetSaveContext,
  input: CsvEditorInput,
  model: CsvEditorModel,
): Promise<void> {
  const groupId = context.editorService.getGroupId(context.editorGroup) ?? 'default';
  if (!model.hasStyleChanges || !model.workbookSnapshot) {
    await context.editorGroupService.saveInputDirect(input, groupId);
    return;
  }
  const result = await ipcService.client.showDialog({
    type: 'question',
    title: 'Save as XLSX',
    message: 'CSV cannot store formatting.',
    detail: 'Save this spreadsheet as XLSX to keep fonts, colors, borders, alignment and sizes?',
    buttons: ['Save as XLSX', 'Save as CSV', 'Cancel'],
    cancelId: 2,
    defaultId: 0,
  });
  if (result.response === 0) {
    await saveCsvAsXlsx(context, input, model);
  } else if (result.response === 1) {
    await context.editorGroupService.saveInputDirect(input, groupId);
  }
}

export async function saveXlsxSpreadsheet(
  context: SpreadsheetSaveContext,
  input: XlsxEditorInput,
  model: XlsxEditorModel,
): Promise<void> {
  if (!model.isDirty) return;
  const groupId = context.editorService.getGroupId(context.editorGroup) ?? 'default';
  if (!model.requiresSaveAsCopy) {
    await context.editorGroupService.saveInputDirect(input, groupId);
    return;
  }
  if ((await input.showSaveCopyDialog(model.lossyReasons)) !== 'save-copy') return;
  const targetPath = await resolveAvailableXlsxPath({
    sourcePath: input.resource,
    projectId: input.projectId,
    file: input.fileTransport,
  });
  await model.saveCopy(targetPath);
  if (model.snapshot) await openSavedWorkbook(context, input, targetPath, model.snapshot);
}