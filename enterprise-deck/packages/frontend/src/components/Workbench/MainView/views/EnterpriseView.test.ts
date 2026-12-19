import { describe, expect, it } from 'vitest';
import { enterpriseLandingPath } from './enterpriseLandingPath';

describe('enterpriseLandingPath', () => {
  it('opens administrators on the overview', () => {
    expect(enterpriseLandingPath(['enterprise.usage.read_all'])).toBe('/overview');
  });

  it('opens ordinary employees on their personal quota report', () => {
    expect(
      enterpriseLandingPath([
        'enterprise.quotas.view',
        'quota_credit_request.read',
        'enterprise.skills.read',
      ]),
    ).toBe('/quotas/me');
  });

  it('uses the Skill catalog when it is the only available Enterprise surface', () => {
    expect(enterpriseLandingPath(['enterprise.skills.read'])).toBe('/skills');
  });
});
