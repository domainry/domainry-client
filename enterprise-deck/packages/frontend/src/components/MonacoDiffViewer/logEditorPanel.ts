import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import { ChangesEditorInput } from '@/services/editor/ChangesEditorInput';
import { DiffEditorInput } from '@/services/editor/DiffEditorInput';

export type EditorPanelPage =
  | 'step_changes'
  | 'task_changes'
  | 'staged_changes'
  | 'staged_all_changes'
  | 'code';

export type EditorPanelTarget =
  | 'search'
  | 'search_files'
  | 'collapse_all'
  | 'split_view'
  | 'unified_view'
  | 'maximize'
  | 'minimize'
  | 'save_all'
  | 'close_other_tab'
  | 'close_all'
  | 'close_saved'
  | 'close_button'
  | 'copy'
  | 'open_in_editor'
  | 'edit_action'
  | 'design_select'
  | 'design_zoom_in'
  | 'design_zoom_out'
  | 'design_zoom_grab'
  | 'design_send_chat';

interface LogEditorPanelDisplayParams {
  page: EditorPanelPage;
}

interface LogEditorPanelClickParams {
  page: EditorPanelPage;
  target: EditorPanelTarget;
}

export const getChangesEditorPage = (input: unknown): EditorPanelPage | undefined => {
  if (input instanceof ChangesEditorInput) {
    return input.fromCheckpointId ? 'step_changes' : 'task_changes';
  }
  if (input instanceof DiffEditorInput) {
    return 'staged_changes';
  }
  return undefined;
};

export const logEditorPanelDisplay = (params: LogEditorPanelDisplayParams) => {
  try {
    telemetryService.log(LogEntry.editorPanel, {
      page: params.page,
      type: 'display',
    });
  } catch (error) {
    console.warn('Editor panel telemetry error:', error);
  }
};

export const logEditorPanelClick = (params: LogEditorPanelClickParams) => {
  try {
    telemetryService.log(LogEntry.editorPanel, {
      page: params.page,
      type: 'click',
      target: params.target,
    });
  } catch (error) {
    console.warn('Editor panel telemetry error:', error);
  }
};
