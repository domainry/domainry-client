import { describe, expect, it } from 'vitest';
import { CODE_REVIEW_TOOL_CARD_CLASS_NAME } from './SolidToolWrapper';

describe('SolidToolWrapper code review style', () => {
  it('uses a 12px radius for code review agent cards', () => {
    expect(CODE_REVIEW_TOOL_CARD_CLASS_NAME).toBe('!rounded-[12px]');
  });
});
