import { describe, expect, it } from 'vitest';
import { getRenderableAvatarColor, isAvatarColor } from './AnimatedAvatar';

describe('AnimatedAvatar helpers', () => {
  it('accepts supported avatar colors', () => {
    expect(isAvatarColor('green')).toBe(true);
    expect(isAvatarColor('blue')).toBe(true);
    expect(isAvatarColor('custom')).toBe(false);
  });

  it('falls back to green for non-renderable avatar values', () => {
    expect(getRenderableAvatarColor('custom')).toBe('green');
    expect(getRenderableAvatarColor('unknown')).toBe('green');
    expect(getRenderableAvatarColor(undefined)).toBe('green');
  });
});
