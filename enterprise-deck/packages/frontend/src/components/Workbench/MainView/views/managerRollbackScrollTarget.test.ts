import { describe, expect, it } from 'vitest';
import { shouldApplyManagerRollbackScroll } from './managerRollbackScrollTarget';

describe('shouldApplyManagerRollbackScroll', () => {
  it('allows scroll when rollback target still matches the current manager view', () => {
    expect(
      shouldApplyManagerRollbackScroll(
        { sessionId: 'session-1', viewId: 'session-1:manager-main' },
        { sessionId: 'session-1', viewId: 'session-1:manager-main' },
      ),
    ).toBe(true);
  });

  it('rejects scroll after switching manager session', () => {
    expect(
      shouldApplyManagerRollbackScroll(
        { sessionId: 'session-1', viewId: 'session-1:manager-main' },
        { sessionId: 'session-2', viewId: 'session-2:manager-main' },
      ),
    ).toBe(false);
  });

  it('rejects scroll after switching manager channel view', () => {
    expect(
      shouldApplyManagerRollbackScroll(
        { sessionId: 'session-1', viewId: 'session-1:manager-main' },
        { sessionId: 'session-1', viewId: 'session-1:manager-channel:oc_1' },
      ),
    ).toBe(false);
  });
});
