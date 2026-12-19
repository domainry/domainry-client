import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

export type ExplorerPage = 'explorer' | 'source_control' | 'search';

export type ExplorerClickTarget =
  | 'refresh'
  | 'close_button'
  | 'new_file'
  | 'new_folder'
  | 'collapse_all'
  | 'open_file'
  | 'stage_all'
  | 'generate_message'
  | 'commit'
  | 'generate_message_with_ai_button'
  | 'unstage_changes'
  | 'stage_changes'
  | 'discard_changes'
  | 'drag_to_move';

export const logExplorerDisplay = (page: ExplorerPage) => {
  try {
    telemetryService.log(LogEntry.explorer, { page, type: 'display' });
  } catch (error) {
    console.warn('Explorer telemetry error:', error);
  }
};

export const logExplorerClick = (page: ExplorerPage, target: ExplorerClickTarget) => {
  try {
    telemetryService.log(LogEntry.explorer, { page, type: 'click', target });
  } catch (error) {
    console.warn('Explorer telemetry error:', error);
  }
};

export const logExplorerDragToMove = (page: ExplorerPage) => {
  try {
    telemetryService.log(LogEntry.workspacePanel, {
      from: 'home',
      page,
      type: 'click',
      target: 'drag_to_move',
    });
  } catch (error) {
    console.warn('Explorer telemetry error:', error);
  }
};
