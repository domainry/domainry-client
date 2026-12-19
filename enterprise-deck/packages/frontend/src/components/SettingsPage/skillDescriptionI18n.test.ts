import type { MessageDescriptor } from '@lingui/core';
import { describe, expect, it } from 'vitest';
import { getSkillDescription, SKILL_DESCRIPTION_I18N } from './skillDescriptionI18n';

describe('skill descriptions', () => {
  it('covers the current visible skill-store snapshot', () => {
    expect(Object.keys(SKILL_DESCRIPTION_I18N)).toHaveLength(79);
  });

  it('resolves a mapped Lingui descriptor by stable skill name', () => {
    const seen: MessageDescriptor[] = [];
    const description = getSkillDescription(
      {
        name: 'agent-browser',
        description: 'Remote description',
      },
      {
        _: descriptor => {
          seen.push(descriptor);
          return 'Localized description';
        },
      },
    );

    expect(description).toBe('Localized description');
    expect(seen[0]?.id).toBe('skill.description.agent-browser');
  });

  it('falls back to the original description for future or user-created skills', () => {
    expect(
      getSkillDescription(
        { name: 'future-skill', description: 'Future description' },
        { _: () => 'unexpected' },
      ),
    ).toBe('Future description');
  });
});
