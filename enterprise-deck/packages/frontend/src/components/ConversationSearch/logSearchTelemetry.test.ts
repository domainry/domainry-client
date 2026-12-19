import type {
  ConversationSearchItem,
  ConversationSearchItemBase,
} from '@/services/ConversationSearch/ConversationSearchService';
import {
  getGlobalSearchRecentItemType,
  getGlobalSearchResultItemType,
  mapTelemetryPageToFeedSearchPage,
} from './logSearchTelemetry';

vi.mock('@/services/TelemetryService', () => ({
  telemetryService: {
    log: vi.fn(),
  },
}));

describe('search telemetry mapping', () => {
  describe('mapTelemetryPageToFeedSearchPage', () => {
    it.each([
      ['manager', 'manager'],
      ['task', 'task'],
      ['reply', 'reply'],
      ['worker', 'worker'],
      ['chat', 'worker'],
      [undefined, 'worker'],
    ] as const)('maps %s to %s', (input, expected) => {
      expect(mapTelemetryPageToFeedSearchPage(input)).toBe(expected);
    });
  });

  describe('getGlobalSearchRecentItemType', () => {
    it.each([
      ['project', 'project'],
      ['manager', 'manager'],
      ['channel', 'manager'],
    ] as const)('maps recent %s item to %s', (sourceType, expected) => {
      expect(
        getGlobalSearchRecentItemType({ sourceType } as ConversationSearchItemBase),
      ).toBe(expected);
    });
  });

  describe('getGlobalSearchResultItemType', () => {
    it('maps thread results to reply', () => {
      expect(
        getGlobalSearchResultItemType({
          isThread: true,
          resultSurface: 'manager',
          taskSessionId: null,
          managerAnchorSurface: null,
        } as ConversationSearchItem),
      ).toBe('reply');
    });

    it('maps project results to task', () => {
      expect(
        getGlobalSearchResultItemType({
          isThread: false,
          resultSurface: 'project',
          taskSessionId: null,
          managerAnchorSurface: null,
        } as ConversationSearchItem),
      ).toBe('task');
    });

    it.each([
      [{ taskSessionId: 'task-session', managerAnchorSurface: null }, 'taskSessionId'],
      [{ taskSessionId: null, managerAnchorSurface: 'task-card' }, 'managerAnchorSurface'],
    ] as const)('maps manager task-card results by %s to task', (overrides) => {
      expect(
        getGlobalSearchResultItemType({
          isThread: false,
          resultSurface: 'manager',
          taskSessionId: null,
          managerAnchorSurface: null,
          ...overrides,
        } as ConversationSearchItem),
      ).toBe('task');
    });

    it('maps manager fallback results to manager', () => {
      expect(
        getGlobalSearchResultItemType({
          isThread: false,
          resultSurface: 'manager',
          taskSessionId: null,
          managerAnchorSurface: null,
        } as ConversationSearchItem),
      ).toBe('manager');
    });
  });
});
