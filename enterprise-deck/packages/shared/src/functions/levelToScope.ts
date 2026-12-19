import type { SkillLevel } from '../types/skill.js';

export function levelToScope(level?: SkillLevel): 'worker' | 'manager' {
  return level === 'manager' ? 'manager' : 'worker';
}
