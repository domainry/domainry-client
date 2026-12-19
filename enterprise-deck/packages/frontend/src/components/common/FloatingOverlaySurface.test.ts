import { describe, expect, it } from 'vitest';
import {
  FLOATING_OVERLAY_FRAME_CLASS_NAME,
  FLOATING_OVERLAY_SURFACE_CLASS_NAME,
} from './FloatingOverlaySurface';

describe('FLOATING_OVERLAY_SURFACE_CLASS_NAME', () => {
  it('defines the shared floating overlay surface', () => {
    expect(FLOATING_OVERLAY_SURFACE_CLASS_NAME).toContain('rounded-[8px]');
    expect(FLOATING_OVERLAY_SURFACE_CLASS_NAME).not.toContain('rounded-[12px]');
    expect(FLOATING_OVERLAY_FRAME_CLASS_NAME).toContain('border-[0.5px]');
    expect(FLOATING_OVERLAY_FRAME_CLASS_NAME).toContain('border-black-clear-10-v2');
    expect(FLOATING_OVERLAY_FRAME_CLASS_NAME).toContain(
      'bg-background-deck-overlay-modal-v2',
    );
    expect(FLOATING_OVERLAY_FRAME_CLASS_NAME).toContain(
      'shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)]',
    );
  });
});
