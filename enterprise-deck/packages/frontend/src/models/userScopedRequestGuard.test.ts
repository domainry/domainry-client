import { describe, expect, it } from 'vitest';
import { isCurrentUserScopedRequest, type UserScopedRequestSnapshot } from './userScopedRequestGuard';

describe('isCurrentUserScopedRequest', () => {
  const current: UserScopedRequestSnapshot = {
    generation: 2,
    userId: 'user-2',
    isLoggedIn: true,
  };

  it('keeps a request current only when generation, user id, and login state match', () => {
    expect(isCurrentUserScopedRequest({ ...current }, current)).toBe(true);
    expect(isCurrentUserScopedRequest({ ...current, generation: 1 }, current)).toBe(false);
    expect(isCurrentUserScopedRequest({ ...current, userId: 'user-1' }, current)).toBe(false);
    expect(isCurrentUserScopedRequest({ ...current, isLoggedIn: false }, current)).toBe(false);
  });
});