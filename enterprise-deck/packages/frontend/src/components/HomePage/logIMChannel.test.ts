import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LogEntry } from '../../services/LogEntry';
import { logIMChannelClick, logIMChannelDisplay } from './logIMChannel';

const telemetryLog = vi.hoisted(() => vi.fn());

vi.mock('../../services/TelemetryService', () => ({
  telemetryService: {
    log: telemetryLog,
  },
}));

describe('logIMChannel', () => {
  beforeEach(() => {
    telemetryLog.mockClear();
  });

  it('logs page display with fixed IM Channel context', () => {
    logIMChannelDisplay('page', { connected_count: 2 });

    expect(telemetryLog).toHaveBeenCalledWith(LogEntry.imChannel, {
      from: 'im_channel',
      page: 'im_channel',
      type: 'display',
      target: 'page',
      ext: {
        connected_count: 2,
      },
    });
  });

  it('logs click events and removes empty optional fields', () => {
    logIMChannelClick('link_channel', {
      channel_type: 'slack',
      manager_id: undefined,
    });

    expect(telemetryLog).toHaveBeenCalledWith(LogEntry.imChannel, {
      from: 'im_channel',
      page: 'im_channel',
      type: 'click',
      target: 'link_channel',
      ext: {
        channel_type: 'slack',
      },
    });
  });
});
