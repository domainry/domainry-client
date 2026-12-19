import { describe, expect, it } from 'vitest';
import {
  TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME,
  TEXT_SELECTION_POPOVER_ICON_ACTION_CLASS_NAME,
  TEXT_SELECTION_POPOVER_MENU_ACTION_CLASS_NAME,
} from './TextSelectionPopoverStyles';

describe('text selection popover control styles', () => {
  it('uses the copy icon button radius and black-clear-4 hover surface', () => {
    expect(TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME).toContain('rounded');
    expect(TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME).not.toContain('rounded-[2px]');
    expect(TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME).toContain(
      'hover:bg-black-clear-4-v2',
    );
    expect(TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME).not.toContain(
      'hover:bg-black-clear-6-v2',
    );
    expect(TEXT_SELECTION_POPOVER_MENU_ACTION_CLASS_NAME).toContain(
      'aria-expanded:bg-black-clear-4-v2',
    );
    expect(TEXT_SELECTION_POPOVER_ICON_ACTION_CLASS_NAME).toContain(
      'data-[hover=true]:!bg-black-clear-4-v2',
    );
  });
});
