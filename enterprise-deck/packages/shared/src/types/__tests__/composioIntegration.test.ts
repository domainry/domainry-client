import { expect, it } from 'vitest';
import type {
  ComposioIntegrationCategory,
  ComposioIntegrationItem,
  ComposioIntegrationListPage,
  ComposioIntegrationListRequest,
} from '../index.js';

it('represents an opaque paginated toolkit query', () => {
  const category: ComposioIntegrationCategory = {
    id: 'productivity',
    name: 'Productivity',
  };
  const item: ComposioIntegrationItem = {
    id: 'google-calendar',
    provider: 'composio',
    toolkitSlug: 'googlecalendar',
    displayName: 'Google Calendar',
    description: 'Manage calendars and events',
    category,
    defaultPrompt: 'Manage my calendar',
    authRequired: true,
    authStatus: 'connected',
    enabled: true,
    available: true,
    toolCount: 8,
  };
  const request: ComposioIntegrationListRequest = {
    cursor: 'opaque-cursor',
    limit: 50,
    search: 'calendar',
    category: 'productivity',
  };
  const page: ComposioIntegrationListPage = {
    items: [item],
    nextCursor: 'next-cursor',
    totalItems: 12,
  };
  expect(request.limit).toBe(50);
  expect(page.nextCursor).toBe('next-cursor');
  expect(page.items[0]?.category).toEqual(category);
});
