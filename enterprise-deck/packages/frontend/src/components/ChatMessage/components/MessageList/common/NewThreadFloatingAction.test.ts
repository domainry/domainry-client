import { describe, expect, it } from 'vitest';
import {
  NEW_THREAD_FLOATING_ACTION_CLASS_NAME,
  NEW_THREAD_FLOATING_ACTION_ICON_SIZE,
} from './NewThreadFloatingAction';

describe('NEW_THREAD_FLOATING_ACTION_CLASS_NAME', () => {
  it('uses the shared popover surface and requested control sizing', () => {
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).toContain('rounded-[8px]');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).toContain('border-[0.5px]');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).toContain('border-black-clear-10-v2');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).toContain(
      'shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)]',
    );
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).toContain('h-[24px]');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).toContain('text-[13px]');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).toContain('font-normal');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).not.toContain('font-semibold');
    expect(NEW_THREAD_FLOATING_ACTION_ICON_SIZE).toBe(14);
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).not.toContain('rounded-[12px]');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).not.toContain('rounded-[2px]');
    expect(NEW_THREAD_FLOATING_ACTION_CLASS_NAME).not.toContain('border-black-clear-6-v2');
  });
});
