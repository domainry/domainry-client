import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

export const logBrowserPanelDisplay = (target?: 'pop_up') => {
  try {
    telemetryService.log(LogEntry.browserPanel, {
      from: 'manager',
      page: 'browser',
      type: 'display',
      ...(target ? { target } : {}),
    });
  } catch (error) {
    console.warn('Browser panel display telemetry error:', error);
  }
};

export type BrowserPanelClickTarget =
  | 'new_tab'
  | 'backward'
  | 'forward'
  | 'refresh'
  | 'more'
  | 'history'
  | 'import_cookie'
  | 'clear_cookie'
  | 'open_in_browser'
  | 'open_devtools'
  | 'enable_element_select_mode'
  | 'add_to_chat'
  | 'edit_now'
  | 'viewport_desktop'
  | 'viewport_mobile';

export const logBrowserPanelClick = (target: BrowserPanelClickTarget, url = '') => {
  try {
    telemetryService.log(LogEntry.browserPanel, {
      from: 'manager',
      page: 'browser',
      type: 'click',
      target,
      ext: { url },
    });
  } catch (error) {
    console.warn('Browser panel click telemetry error:', error);
  }
};
