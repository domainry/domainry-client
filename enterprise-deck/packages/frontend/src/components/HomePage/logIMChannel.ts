import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import type { ConfigurableChannelType } from './channelSetupMeta';

export type IMChannelConnectionStatus = 'unlinked' | 'linked' | 'pending' | 'failed';

export type IMChannelDisplayTarget = 'page' | 'channel';

export type IMChannelClickTarget =
  | 'link_channel'
  | 'select_channel'
  | 'select_manager'
  | 'connect_submit'
  | 'connect_cancel'
  | 'delete_entry'
  | 'delete_confirm'
  | 'delete_cancel'
  | 'copy_link';

export interface IMChannelTelemetryExt {
  connected_count?: number;
  channel_type?: ConfigurableChannelType;
  connection_status?: IMChannelConnectionStatus;
  manager_id?: string;
  manager_name?: string;
  manager_session_id?: string;
  channel_id?: string;
  channel_name?: string;
  chat_type?: 'group';
  connection_id?: string;
}

function cleanExt(ext: IMChannelTelemetryExt): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(ext).filter(([, value]) => value !== undefined && value !== null),
  );
}

export function logIMChannelDisplay(target: IMChannelDisplayTarget, ext: IMChannelTelemetryExt = {}) {
  try {
    telemetryService.log(LogEntry.imChannel, {
      from: 'im_channel',
      page: 'im_channel',
      type: 'display',
      target,
      ext: cleanExt(ext),
    });
  } catch (error) {
    console.warn('IM Channel display telemetry error:', error);
  }
}

export function logIMChannelClick(target: IMChannelClickTarget, ext: IMChannelTelemetryExt = {}) {
  try {
    telemetryService.log(LogEntry.imChannel, {
      from: 'im_channel',
      page: 'im_channel',
      type: 'click',
      target,
      ext: cleanExt(ext),
    });
  } catch (error) {
    console.warn('IM Channel click telemetry error:', error);
  }
}
