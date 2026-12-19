import { describe, expect, it } from 'vitest';
import { isOrdinaryRunningPromptMessage } from '../runningMessagePrompt';

describe('isOrdinaryRunningPromptMessage', () => {
  it('blocks manager initiated prompts by default and allows them only when explicit', () => {
    const prompt = {
      mode: 'normal',
      initiatedByManager: true,
    };

    expect(isOrdinaryRunningPromptMessage(prompt, { isManagerInitiated: true })).toBe(false);
    expect(
      isOrdinaryRunningPromptMessage(prompt, {
        isManagerInitiated: true,
        allowVerifiedRunningSteer: true,
      }),
    ).toBe(true);
  });
});
